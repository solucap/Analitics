/**
 * routes.kpis.js — Rotas de KPIs
 * Autor: Josimar Duarte do Nascimento
 * Responsabilidade: rotas de KPIs.
 * Todas as rotas consultam o kpi.repository.
 * Cache em memoria para performance (TTL 60s).
 */

import { Router } from "express";
import crypto from "crypto";
import NodeCache from "node-cache";
import * as kpi from "./kpi.repository.js";
import log from "./logger.js";

const router = Router();

// ============================================================
// CACHE COM NodeCache (TTL automático, isolado por usuario)
// ============================================================

const CACHE_TTL_SEC = Number(process.env.CACHE_TTL_SEC || 60);

const cache = new NodeCache({
  stdTTL: CACHE_TTL_SEC,
  checkperiod: Math.floor(CACHE_TTL_SEC * 1.5),
  useClones: false,
  maxKeys: 500,
});

function generateCacheKey(req, visao, from, to, compareFrom, compareTo) {
  if (!req.user?.id) {
    throw new Error("Usuário não autenticado");
  }

  const filters = `${visao}|${from || ""}|${to || ""}|${compareFrom || ""}|${compareTo || ""}`;
  const hash = crypto.createHash("md5").update(filters).digest("hex");
  return `dashboard:user:${req.user.id}:${hash}`;
}

export function invalidateCache() {
  const count = cache.keys().length;
  cache.flushAll();
  if (count > 0) log.info({ entries: count }, "Cache invalidado");
}

// ============================================================
// ENDPOINT CONSOLIDADO (com cache)
// GET /api/dashboard?view=consultoria&from=2026-03-01&to=2026-04-12
// ============================================================

// ============================================================
// VALIDACAO
// ============================================================

const VALID_VIEWS = ["consultoria", "desenvolvimento"];
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function validateDateRange(query, fromKey, toKey, errors) {
  const fromVal = query[fromKey];
  const toVal = query[toKey];

  if (fromVal) {
    if (!DATE_REGEX.test(fromVal)) {
      errors.push(`${fromKey} inválido: "${fromVal}". Use formato: YYYY-MM-DD`);
    } else if (isNaN(Date.parse(fromVal))) {
      errors.push(`${fromKey} não é uma data válida: "${fromVal}"`);
    }
  }

  if (toVal) {
    if (!DATE_REGEX.test(toVal)) {
      errors.push(`${toKey} inválido: "${toVal}". Use formato: YYYY-MM-DD`);
    } else if (isNaN(Date.parse(toVal))) {
      errors.push(`${toKey} não é uma data válida: "${toVal}"`);
    }
  }

  if (fromVal && toVal && !errors.length) {
    if (new Date(fromVal) > new Date(toVal)) {
      errors.push(`${fromKey} (${fromVal}) não pode ser maior que ${toKey} (${toVal})`);
    }
  }
}

function validateDashboardParams(query) {
  const errors = [];
  const view = query.view || "consultoria";

  if (!VALID_VIEWS.includes(view)) {
    errors.push(`view inválido: "${view}". Use: ${VALID_VIEWS.join(" | ")}`);
  }

  validateDateRange(query, "from", "to", errors);
  validateDateRange(query, "compareFrom", "compareTo", errors);

  // compareFrom/compareTo só faz sentido com from/to definidos
  const hasCompare = query.compareFrom || query.compareTo;
  const hasMain = query.from && query.to;
  if (hasCompare && !hasMain) {
    errors.push("compareFrom/compareTo exigem from e to definidos");
  }
  if (hasCompare && !(query.compareFrom && query.compareTo)) {
    errors.push("compareFrom e compareTo devem ser fornecidos juntos");
  }

  return errors;
}

router.get("/api/dashboard", async (req, res) => {
  try {
    const errors = validateDashboardParams(req.query);
    if (errors.length) {
      log.warn({ errors }, "Dashboard params inválidos");
      return res.status(400).json({ error: "Parâmetros inválidos", details: errors });
    }

    const visao = req.query.view || "consultoria";
    const from = req.query.from || undefined;
    const to = req.query.to || undefined;
    const compareFrom = req.query.compareFrom || undefined;
    const compareTo = req.query.compareTo || undefined;
    const wantsCompare = !!(compareFrom && compareTo) && visao === "consultoria";
    const key = generateCacheKey(req, visao, from, to, compareFrom, compareTo);

    const cached = cache.get(key);
    if (cached) {
      log.debug({ visao, userId: req.user.id }, "Dashboard cache HIT");
      res.set("X-Cache", "HIT");
      return res.json(cached);
    }

    const start = Date.now();
    const [data, compare] = await Promise.all([
      kpi.getDashboard(visao, from, to),
      wantsCompare ? kpi.getDashboard(visao, compareFrom, compareTo) : Promise.resolve(null),
    ]);
    const ms = Date.now() - start;

    if (compare) {
      data.compare = compare;
      data.compareRange = { from: compareFrom, to: compareTo };
    }

    cache.set(key, data);

    log.info({ visao, ms, from, to, compareFrom, compareTo, userId: req.user.id }, "Dashboard carregado");
    res.set("X-Cache", "MISS");
    res.json(data);
  } catch (err) {
    log.error({ err }, "Dashboard falhou");
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// ENDPOINTS INDIVIDUAIS (mantidos para compatibilidade)
// ============================================================

function getVisao(req) {
  // Detecta visao pelos parametros de equipe (compatibilidade)
  const equipe = req.query.equipe;
  if (equipe === "Desenvolvimento") return "desenvolvimento";
  if (Array.isArray(equipe) && equipe.includes("Desenvolvimento")) return "desenvolvimento";
  return "consultoria";
}

// Summary
router.get("/kpis/summary", async (req, res) => {
  try {
    const visao = getVisao(req);
    const { from, to } = req.query;
    const data = (from || to)
      ? await kpi.getSummaryPeriodo(visao, from, to)
      : await kpi.getSummary(visao);
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Status
router.get("/kpis/by-status", async (req, res) => {
  try {
    const data = await kpi.getByStatus(getVisao(req), req.query.from, req.query.to);
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// SLA
router.get("/kpis/by-sla", async (req, res) => {
  try {
    const data = await kpi.getSLA(getVisao(req));
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Canais
router.get("/kpis/by-channel", async (req, res) => {
  try {
    const data = await kpi.getByCanal(getVisao(req), req.query.from, req.query.to);
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/kpis/by-channel-period", async (req, res) => {
  try {
    const data = await kpi.getByCanal(getVisao(req), req.query.from, req.query.to);
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Urgencia
router.get("/kpis/by-urgency", async (req, res) => {
  try {
    const data = await kpi.getByUrgencia(getVisao(req), req.query.from, req.query.to);
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/kpis/by-urgency-period", async (req, res) => {
  try {
    const data = await kpi.getByUrgencia(getVisao(req), req.query.from, req.query.to);
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Categoria
router.get("/kpis/by-category", async (req, res) => {
  try {
    const data = await kpi.getByCategoria(getVisao(req));
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Agente
router.get("/kpis/by-agent", async (req, res) => {
  try {
    const data = await kpi.getByAgente(getVisao(req), req.query.from, req.query.to);
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Equipe
router.get("/kpis/by-team", async (req, res) => {
  try {
    const r = await (await import("../db.js")).default.query(`
      SELECT equipe AS name, COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido')) AS concluidos,
        COUNT(*) FILTER (WHERE status_ticket NOT IN ('Fechado','Resolvido')) AS abertos
      FROM tickets WHERE equipe IN ('Consultoria','Desenvolvimento','Comercial')
        AND situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'
        AND status_ticket <> 'Cancelado'
      GROUP BY equipe ORDER BY total DESC
    `);
    res.json(r.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Por dia
router.get("/kpis/by-day", async (req, res) => {
  try {
    const data = await kpi.getByDia(getVisao(req), req.query.from, req.query.to);
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Semanal
router.get("/kpis/weekly", async (req, res) => {
  try {
    const rows = await kpi.getBacklogSemanal(getVisao(req), req.query.from, req.query.to);
    // Formato compativel com frontend atual
    res.json(rows.map(r => ({
      semana: r.semana,
      criados: r.criados,
      concluidos: r.encerrados
    })));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Aguardando
router.get("/kpis/waiting", async (req, res) => {
  try {
    const data = await kpi.getAguardando(getVisao(req));
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Encerrados por agente
router.get("/kpis/closed-by-agent", async (req, res) => {
  try {
    const data = await kpi.getEncerradosByAgente(getVisao(req), req.query.from, req.query.to);
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Suporte vs Dev
router.get("/kpis/support-vs-dev", async (req, res) => {
  try {
    const data = await kpi.getSuporteVsDev();
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Dev open
router.get("/kpis/dev-open", async (req, res) => {
  try {
    const data = await kpi.getDevOpenByCategoria();
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Dev SLA
router.get("/kpis/dev-sla", async (req, res) => {
  try {
    const data = await kpi.getDevSLA();
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Open by team
router.get("/kpis/open-by-team", async (req, res) => {
  try {
    const r = await (await import("../db.js")).default.query(`
      SELECT equipe AS name, COUNT(*) AS value
      FROM tickets WHERE equipe IN ('Consultoria','Desenvolvimento','Comercial')
        AND status_ticket NOT IN ('Fechado','Resolvido','Cancelado')
        AND situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'
      GROUP BY equipe ORDER BY value DESC
    `);
    res.json(r.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/kpis/open-by-team-period", async (req, res) => {
  try {
    const { from, to } = req.query;
    const conditions = [
      "equipe IN ('Consultoria','Desenvolvimento','Comercial')",
      "status_ticket NOT IN ('Fechado','Resolvido','Cancelado')",
      "situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'",
    ];
    const params = [];
    if (from) { params.push(from); conditions.push(`aberto_em >= $${params.length}`); }
    if (to) { params.push(to); conditions.push(`aberto_em <= $${params.length}`); }
    const r = await (await import("../db.js")).default.query(
      `SELECT equipe AS name, COUNT(*) AS value FROM tickets WHERE ${conditions.join(" AND ")} GROUP BY equipe ORDER BY value DESC`,
      params
    );
    res.json(r.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

export default router;
