/**
 * server.js — Solucap Analytics
 * Autor: Josimar Duarte do Nascimento
 * Refatorado: usa kpi.repository + routes.kpis + endpoint consolidado.
 * Regras de negocio nas views SQL (fonte unica).
 */

import "dotenv/config";
import express from "express";
import fetch from "node-fetch";
import cors from "cors";
import DOMPurify from "isomorphic-dompurify";
import { initDb } from "./db.js";
import { syncFromApi } from "./api-sync.js";
import kpiRoutes, { invalidateCache } from "./src/routes.kpis.js";
import log from "./src/logger.js";
import { globalLimiter, iaLimiter } from "./src/middleware/rateLimiter.js";
import { validate } from "./src/middleware/validate.js";
import { chatSchema, analyzeSchema } from "./src/middleware/schemas.js";
import authRoutes, { requireAuth } from "./src/auth.js";
import { httpLogger, requestId } from "./src/middleware/httpLogger.js";
import { errorHandler } from "./src/middleware/errorHandler.js";
import predictiveRoutes from "./src/routes.predictive.js";

const MAX_AI_OUTPUT = 10000;

function sanitizeAIOutput(text) {
  if (!text || typeof text !== "string") return "";
  
  const clean = DOMPurify.sanitize(text, {
    ALLOWED_TAGS: ["b", "i", "em", "strong", "ul", "ol", "li", "p", "br", "h1", "h2", "h3", "code", "pre"],
    ALLOWED_ATTR: [],
    KEEP_CONTENT: true
  });
  
  return clean.slice(0, MAX_AI_OUTPUT);
}

const app = express();

// CORS restrito (produção: configurar origin)
const ALLOWED_ORIGINS = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(",")
  : ["http://localhost:5173", "http://localhost:5174"];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) callback(null, true);
    else callback(null, true); // permissivo em dev, restringir em prod
  }
}));
app.use(express.json({ limit: "1mb" }));
app.use(requestId);
app.use(httpLogger);
app.use(globalLimiter);

// ============================================================
// AUTH — login, setup, JWT
// ============================================================

app.use(authRoutes);

// Proteger rotas com JWT
app.use("/api", requireAuth);
app.use("/kpis", requireAuth);

// ============================================================
// HEALTH CHECK (sem autenticacao)
// ============================================================

app.get("/health", async (req, res) => {
  let database = "error";
  let ticketCount = 0;
  try {
    const r = await (await import("./db.js")).default.query("SELECT COUNT(*) AS total FROM tickets");
    database = "connected";
    ticketCount = Number(r.rows[0].total);
  } catch {}

  const uptime = process.uptime();
  const h = Math.floor(uptime / 3600);
  const m = Math.floor((uptime % 3600) / 60);
  const s = Math.floor(uptime % 60);

  res.json({
    status: database === "connected" ? "ok" : "degraded",
    uptime: `${h}h ${m}m ${s}s`,
    uptimeSeconds: Math.floor(uptime),
    database,
    tickets: ticketCount,
    lastSync: lastSync ? lastSync.toISOString() : null,
    autoSync: (process.env.ENABLE_AUTO_SYNC || "true").toLowerCase() === "true",
    version: "1.1",
  });
});

// ============================================================
// SYNC
// ============================================================

let lastSync = null;

app.post("/sync", requireAuth, async (req, res) => {
  try {
    const token = process.env.MOVIDESK_TOKEN;
    if (!token) return res.status(500).json({ error: "MOVIDESK_TOKEN não configurado no servidor", requestId: req.requestId });

    const start = Date.now();
    const result = await syncFromApi(token, req.body?.startDate);
    lastSync = new Date();
    invalidateCache();
    log.info({ user: req.user?.username, total: result.total, ms: Date.now() - start }, "Sync manual concluído");
    res.json(result);
  } catch (err) {
    log.error({ err, user: req.user?.username }, "Sync manual falhou");
    res.status(500).json({ error: err.message, requestId: req.requestId });
  }
});

app.get("/sync/status", requireAuth, (req, res) => {
  res.json({ lastSync: lastSync ? lastSync.toISOString() : null });
});

// ============================================================
// KPIs — todas as rotas via kpi.repository (fonte unica)
// ============================================================

app.use(kpiRoutes);
app.use("/predictive", requireAuth, predictiveRoutes);

// ============================================================
// IA
// ============================================================

app.post("/analyze", requireAuth, iaLimiter, validate(analyzeSchema), async (req, res) => {
  try {
    const { tickets, contexto } = req.body;
    const extra = contexto ? `\nContexto adicional: ${contexto}` : "";
    const prompt = `Você é um analista de suporte.\n\nAnalise os dados abaixo e responda:\n1. Onde está o principal problema?\n2. Qual equipe está sobrecarregada?\n3. Existe gargalo?\n4. 3 recomendações práticas${extra}\n\nDados:\n${JSON.stringify(tickets)}`;

    log.info({ user: req.user?.username, ticketCount: tickets.length }, "Análise IA solicitada");

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": process.env.CLAUDE_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: "claude-haiku-4-5-20251001", max_tokens: 800, messages: [{ role: "user", content: prompt }] })
    });

    const data = await response.json();
    if (!response.ok || data?.error) {
      log.warn({ status: response.status, error: data?.error }, "Claude API retornou erro");
      return res.status(502).json({ error: "Servico de IA indisponivel no momento", requestId: req.requestId });
    }
    const rawAnalysis = data?.content?.[0]?.text;
    if (!rawAnalysis) {
      return res.status(502).json({ error: "IA nao retornou resposta", requestId: req.requestId });
    }
    const analysis = sanitizeAIOutput(rawAnalysis);
    res.json({ analysis, requestId: req.requestId });
  } catch (err) {
    log.error({ err, user: req.user?.username }, "Análise IA falhou");
    res.status(500).json({ error: err.message, requestId: req.requestId });
  }
});

app.post("/chat", requireAuth, iaLimiter, validate(chatSchema), async (req, res) => {
  try {
    const { message, tickets } = req.body;
    const prompt = `Você é um especialista em suporte técnico.\n\nResponda a pergunta com base nos dados abaixo.\n\nPergunta:\n${message}\n\nDados:\n${JSON.stringify(tickets)}`;

    log.info({ user: req.user?.username, ticketCount: tickets.length }, "Chat IA solicitado");

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": process.env.CLAUDE_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: "claude-haiku-4-5-20251001", max_tokens: 800, messages: [{ role: "user", content: prompt }] })
    });

    const data = await response.json();
    if (!response.ok || data?.error) {
      log.warn({ status: response.status, error: data?.error }, "Claude API retornou erro (chat)");
      return res.status(502).json({ error: "Servico de IA indisponivel no momento", requestId: req.requestId });
    }
    const rawReply = data?.content?.[0]?.text;
    if (!rawReply) {
      return res.status(502).json({ error: "IA nao retornou resposta", requestId: req.requestId });
    }
    const reply = sanitizeAIOutput(rawReply);
    res.json({ reply, requestId: req.requestId });
  } catch (err) {
    log.error({ err, user: req.user?.username }, "Chat IA falhou");
    res.status(500).json({ error: err.message, requestId: req.requestId });
  }
});

// ============================================================
// ERROR HANDLER (deve ser o último middleware)
// ============================================================

app.use(errorHandler);

// ============================================================
// START
// ============================================================

await initDb();

async function autoSync(full = false) {
  const token = process.env.MOVIDESK_TOKEN;
  if (!token || token === "cole_seu_token_movidesk_aqui") {
    log.warn("MOVIDESK_TOKEN não configurado — sync desativado");
    return;
  }

  try {
    const mode = full || !lastSync ? "completo (90 dias)" : "incremental (3 dias)";
    log.info({ mode }, "Sync automático iniciado");

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - (full || !lastSync ? 90 : 3));

    const result = await syncFromApi(token, startDate.toISOString().slice(0, 10));
    lastSync = new Date();
    invalidateCache();
    log.info({ total: result.total, mode }, "Sync automático concluído");
  } catch (err) {
    log.error({ err }, "Sync automático falhou");
  }
}

const AUTO_SYNC = (process.env.ENABLE_AUTO_SYNC || "true").toLowerCase() === "true";
const PORT = process.env.PORT || 3000;

app.listen(PORT, async () => {
  log.info({ port: PORT, version: "1.1" }, "Solucap Analytics iniciado");

  if (AUTO_SYNC) {
    await autoSync(true);
    const interval = (Number(process.env.SYNC_INTERVAL_MIN) || 30) * 60 * 1000;
    setInterval(() => autoSync(false), interval);
    log.info({ intervalMin: process.env.SYNC_INTERVAL_MIN || 30 }, "Sync automático ativado");
  } else {
    log.warn("Sync automático DESATIVADO (ENABLE_AUTO_SYNC=false)");
  }
});
