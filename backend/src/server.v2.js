/**
 * server.v2.js — Servidor refatorado
 * Autor: Josimar Duarte do Nascimento
 * Servidor refatorado com separacao de responsabilidades.
 *
 * Para usar: node src/server.v2.js
 * Ou renomear para server.js quando estiver pronto.
 */

import "dotenv/config";
import express from "express";
import fetch from "node-fetch";
import cors from "cors";
import { initDb } from "../db.js";
import { syncFromApi } from "./sync.service.js";
import kpiRoutes from "./routes.kpis.js";

const app = express();

app.use(cors());
app.use(express.json());

// ============================================================
// SYNC
// ============================================================

let lastSync = null;

app.post("/sync", async (req, res) => {
  try {
    const token = req.body.token || process.env.MOVIDESK_TOKEN;
    if (!token) return res.status(400).json({ error: "Token obrigatório" });

    const result = await syncFromApi(token, {
      startDate: req.body.startDate,
      incremental: false
    });
    lastSync = new Date();
    res.json(result);
  } catch (err) {
    console.error("Erro sync:", err);
    res.status(500).json({ error: err.message });
  }
});

app.get("/sync/status", (req, res) => {
  res.json({ lastSync: lastSync ? lastSync.toISOString() : null });
});

// ============================================================
// KPIs (todas as rotas via router)
// ============================================================

app.use(kpiRoutes);

// ============================================================
// IA
// ============================================================

app.post("/analyze", async (req, res) => {
  try {
    const { tickets } = req.body;
    const prompt = `Você é um analista de suporte.\n\nAnalise os dados abaixo e responda:\n1. Onde está o principal problema?\n2. Qual equipe está sobrecarregada?\n3. Existe gargalo?\n4. 3 recomendações práticas\n\nDados:\n${JSON.stringify(tickets.slice(0, 200))}`;

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": process.env.CLAUDE_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: 800, messages: [{ role: "user", content: prompt }] })
    });

    const data = await response.json();
    console.log("Resposta IA:", JSON.stringify(data).slice(0, 500));
    res.json({ analysis: data?.content?.[0]?.text || `Erro IA: ${JSON.stringify(data?.error || data)}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/chat", async (req, res) => {
  try {
    const { message, tickets } = req.body;
    const prompt = `Você é um especialista em suporte técnico.\n\nResponda a pergunta com base nos dados abaixo.\n\nPergunta:\n${message}\n\nDados:\n${JSON.stringify(tickets.slice(0, 200))}`;

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": process.env.CLAUDE_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: 800, messages: [{ role: "user", content: prompt }] })
    });

    const data = await response.json();
    res.json({ reply: data?.content?.[0]?.text || "Sem resposta" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// RETROCOMPATIBILIDADE: /tickets (API Movidesk direta)
// ============================================================

app.get("/tickets", async (req, res) => {
  try {
    const { token, startDate } = req.query;
    const PAGE_SIZE = 1000;
    const fields = "id,subject,status,urgency,createdDate,closedIn,resolvedIn,lastUpdate,owner,ownerTeam,category,origin,justification";
    let allTickets = [];
    let skip = 0;

    const defaultStart = new Date();
    defaultStart.setDate(defaultStart.getDate() - 90);
    const filterDate = startDate || defaultStart.toISOString().slice(0, 10);
    const filter = `createdDate ge ${filterDate}T00:00:00.00z`;

    while (true) {
      const url = `https://api.movidesk.com/public/v1/tickets?token=${token}&$select=${fields}&$top=${PAGE_SIZE}&$skip=${skip}&$orderby=createdDate desc&$filter=${encodeURIComponent(filter)}`;
      const response = await fetch(url);
      if (!response.ok) return res.status(500).json({ error: "Erro na API do Movidesk" });
      const data = await response.json();
      allTickets = allTickets.concat(data);
      if (data.length < PAGE_SIZE) break;
      skip += PAGE_SIZE;
    }
    res.json(allTickets);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// START
// ============================================================

await initDb();

async function autoSync(full = false) {
  const token = process.env.MOVIDESK_TOKEN;
  if (!token || token === "cole_seu_token_movidesk_aqui") {
    console.log("⚠️  MOVIDESK_TOKEN não configurado — sync desativado");
    return;
  }

  try {
    console.log(`🔄 Sync ${full || !lastSync ? "completo (90 dias)" : "incremental (3 dias)"}...`);
    const result = await syncFromApi(token, {
      incremental: !full && !!lastSync
    });
    lastSync = new Date();
    console.log(`✅ Sync: ${result.total} tickets (${lastSync.toLocaleTimeString("pt-BR")})`);
  } catch (err) {
    console.error("❌ Erro sync:", err.message);
  }
}

app.listen(3000, async () => {
  console.log("🚀 Solucap Analytics v2 rodando em http://localhost:3000");
  console.log("   Endpoint consolidado: GET /api/dashboard?view=consultoria");

  await autoSync(true);

  const interval = (Number(process.env.SYNC_INTERVAL_MIN) || 30) * 60 * 1000;
  setInterval(() => autoSync(false), interval);
  console.log(`⏰ Sync a cada ${process.env.SYNC_INTERVAL_MIN || 30} min`);
});
