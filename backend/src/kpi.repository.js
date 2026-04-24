/**
 * kpi.repository.js — Consultas analiticas
 * Autor: Josimar Duarte do Nascimento
 * Responsabilidade: consultar views analiticas do banco.
 * Todas as queries usam as views vw_kpi_* criadas no script 003.
 * Nenhuma logica de negocio aqui — apenas SQL.
 */

import pool from "../db.js";

// ============================================================
// HELPERS
// ============================================================

function resolveEquipeGrupo(visao) {
  if (visao === "desenvolvimento") return "Desenvolvimento";
  return "Consultoria";
}

function addPeriodFilter(params, conditions, from, to) {
  if (from) { params.push(from); conditions.push(`dia >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`dia <= $${params.length}`); }
}

// ============================================================
// SUMMARY (stat cards)
// ============================================================

export async function getSummary(visao) {
  const grupo = resolveEquipeGrupo(visao);
  const r = await pool.query(`
    SELECT
      SUM(total) AS total,
      SUM(abertos) AS abertos,
      SUM(encerrados) AS encerrados,
      SUM(resolvidos) AS resolvidos,
      ROUND(SUM(encerrados)::NUMERIC / NULLIF(SUM(total), 0) * 100, 1) AS taxa_resolucao,
      ROUND(AVG(tempo_medio_dias), 1) AS tempo_medio_dias,
      ROUND(AVG(media_dia_util), 1) AS media_dia_util,
      SUM(fcr_total) AS fcr_total
    FROM vw_kpi_summary
    WHERE equipe_grupo = $1
  `, [grupo]);
  return r.rows[0];
}

/**
 * Summary filtrado por periodo.
 */
export async function getSummaryPeriodo(visao, from, to) {
  const grupo = resolveEquipeGrupo(visao);
  const conditions = ["equipe_grupo = $1"];
  const params = [grupo];

  if (from) { params.push(from); conditions.push(`dia >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`dia <= $${params.length}`); }

  const where = conditions.join(" AND ");
  const r = await pool.query(`
    SELECT
      SUM(total) AS total,
      SUM(abertos) AS abertos,
      SUM(encerrados) AS encerrados,
      ROUND(SUM(encerrados)::NUMERIC / NULLIF(SUM(total), 0) * 100, 1) AS taxa_resolucao,
      COUNT(DISTINCT dia) FILTER (WHERE EXTRACT(DOW FROM dia) BETWEEN 1 AND 5) AS dias_uteis
    FROM vw_kpi_summary_periodo
    WHERE ${where}
  `, params);

  const row = r.rows[0];
  if (row && row.total && row.dias_uteis) {
    row.media_dia_util = (Number(row.total) / Number(row.dias_uteis)).toFixed(1);
  }
  return row;
}

// ============================================================
// STATUS
// ============================================================

export async function getByStatus(visao, from, to) {
  const grupo = resolveEquipeGrupo(visao);
  const equipes = grupo === "Consultoria" ? ["Consultoria", "Comercial"] : ["Desenvolvimento"];
  const ph = equipes.map((_, i) => `$${i + 1}`).join(",");
  const params = [...equipes];
  const conditions = [
    `equipe IN (${ph})`,
    `situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'`,
    `status_ticket <> 'Cancelado'`,
    `(NOT COALESCE(is_moreflex, false) OR equipe != 'Desenvolvimento')`,
  ];

  if (from) { params.push(from); conditions.push(`aberto_em >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`aberto_em <= $${params.length}`); }

  const r = await pool.query(`
    SELECT
      CASE WHEN status_ticket IN ('Fechado','Resolvido') THEN 'Encerrados'
           ELSE status_ticket END AS name,
      COUNT(*) AS value
    FROM tickets WHERE ${conditions.join(" AND ")}
    GROUP BY 1 ORDER BY value DESC
  `, params);
  return r.rows;
}

// ============================================================
// SLA (tempo real)
// ============================================================

export async function getSLA(visao) {
  const grupo = resolveEquipeGrupo(visao);
  const r = await pool.query(`
    SELECT sla_status AS name, SUM(total) AS value, MIN(sla_ordem) AS ord
    FROM vw_kpi_sla
    WHERE equipe_grupo = $1
    GROUP BY sla_status
    ORDER BY ord
  `, [grupo]);
  return r.rows;
}

export async function getSLAResumo(visao) {
  const grupo = resolveEquipeGrupo(visao);
  const r = await pool.query(
    "SELECT * FROM vw_kpi_sla_resumo WHERE equipe_grupo = $1",
    [grupo]
  );
  return r.rows[0];
}

// ============================================================
// BACKLOG SEMANAL
// ============================================================

export async function getBacklogSemanal(visao, from, to) {
  const grupo = resolveEquipeGrupo(visao);

  // Calcular backlog desde o inicio, depois filtrar periodo para exibicao
  // Assim o backlog_acumulado reflete o historico real
  const r = await pool.query(`
    WITH semanal AS (
      SELECT semana, semana_label,
             SUM(criados)::INTEGER AS criados,
             SUM(encerrados)::INTEGER AS encerrados,
             SUM(variacao)::INTEGER AS variacao
      FROM vw_kpi_backlog_semanal
      WHERE equipe_grupo = $1
      GROUP BY semana, semana_label
    ),
    com_backlog AS (
      SELECT *,
             SUM(variacao) OVER (ORDER BY semana ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)::INTEGER AS backlog_acumulado
      FROM semanal
    )
    SELECT * FROM com_backlog
    WHERE 1=1
      ${from ? `AND semana >= $2` : ""}
      ${to ? `AND semana <= $${from ? 3 : 2}` : ""}
    ORDER BY semana
  `, [grupo, ...(from ? [from] : []), ...(to ? [to] : [])]);
  return r.rows;
}

// ============================================================
// POR AGENTE
// ============================================================

export async function getByAgente(visao, from, to) {
  const grupo = resolveEquipeGrupo(visao);
  const equipes = grupo === "Consultoria" ? ["Consultoria", "Comercial"] : ["Desenvolvimento"];
  const ph = equipes.map((_, i) => `$${i + 1}`).join(",");
  const params = [...equipes];
  const conditions = [
    `equipe IN (${ph})`,
    `situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'`,
    `status_ticket <> 'Cancelado'`,
    `(NOT COALESCE(is_moreflex, false) OR equipe != 'Desenvolvimento')`,
    `agente IS NOT NULL`, `agente != ''`,
  ];

  if (from) { params.push(from); conditions.push(`aberto_em >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`aberto_em <= $${params.length}`); }

  const r = await pool.query(`
    SELECT agente AS name,
      COUNT(*) AS total,
      COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido')) AS encerrados,
      COUNT(*) FILTER (WHERE status_ticket NOT IN ('Fechado','Resolvido')) AS abertos,
      COUNT(*) FILTER (WHERE status_ticket = 'Fechado') AS fechados,
      COUNT(*) FILTER (WHERE status_ticket = 'Resolvido') AS resolvidos,
      ROUND(COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido'))::NUMERIC
            / NULLIF(COUNT(*), 0)::NUMERIC * 100, 1) AS taxa_resolucao,
      ROUND(AVG(CASE WHEN tempo_vida_dias > 0 THEN tempo_vida_dias END)::NUMERIC, 1) AS tempo_medio_dias,
      ROUND(AVG(CASE WHEN tempo_vida_minutos > 0 THEN tempo_vida_minutos END)::NUMERIC / 60, 1) AS tempo_medio_horas,
      ROUND(COUNT(*)::NUMERIC
            / NULLIF(COUNT(DISTINCT aberto_em::DATE) FILTER (WHERE EXTRACT(DOW FROM aberto_em) BETWEEN 1 AND 5), 0)::NUMERIC, 1) AS media_dia_util
    FROM tickets
    WHERE ${conditions.join(" AND ")}
    GROUP BY agente
    ORDER BY COUNT(*) DESC
  `, params);
  return r.rows;
}

// ============================================================
// POR CATEGORIA
// ============================================================

export async function getByCategoria(visao) {
  const grupo = resolveEquipeGrupo(visao);
  const r = await pool.query(`
    SELECT categoria_agrupada AS name, SUM(total) AS total,
           SUM(em_aberto) AS em_aberto, SUM(encerrados) AS encerrados
    FROM vw_kpi_por_categoria
    WHERE equipe_grupo = $1
    GROUP BY categoria_agrupada, categoria_ordem
    ORDER BY categoria_ordem
  `, [grupo]);
  return r.rows;
}

/**
 * Categorias dos tickets em aberto do desenvolvimento (painel especifico).
 */
export async function getDevOpenByCategoria() {
  const r = await pool.query(`
    SELECT categoria_agrupada AS categoria, SUM(em_aberto) AS total
    FROM vw_kpi_por_categoria
    WHERE equipe_grupo = 'Desenvolvimento' AND em_aberto > 0
    GROUP BY categoria_agrupada, categoria_ordem
    ORDER BY categoria_ordem
  `);
  return r.rows;
}

// ============================================================
// POR URGENCIA
// ============================================================

export async function getByUrgencia(visao, from, to) {
  const grupo = resolveEquipeGrupo(visao);
  const equipes = grupo === "Consultoria" ? ["Consultoria", "Comercial"] : ["Desenvolvimento"];
  const ph = equipes.map((_, i) => `$${i + 1}`).join(",");
  const params = [...equipes];
  const conditions = [
    `equipe IN (${ph})`,
    `situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'`,
    `status_ticket <> 'Cancelado'`,
    `(NOT COALESCE(is_moreflex, false) OR equipe != 'Desenvolvimento')`,
  ];

  if (from) { params.push(from); conditions.push(`aberto_em >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`aberto_em <= $${params.length}`); }

  const r = await pool.query(`
    SELECT
      CASE
        WHEN urgencia IS NULL OR urgencia = '' THEN 'Sem urgencia'
        WHEN urgencia LIKE '1%' THEN 'Critico'
        WHEN urgencia LIKE '2%' THEN 'Alta'
        WHEN urgencia LIKE '3%' THEN 'Media'
        ELSE 'Baixa'
      END AS name,
      COUNT(*) AS value
    FROM tickets WHERE ${conditions.join(" AND ")}
    GROUP BY 1
    ORDER BY MIN(CASE
      WHEN urgencia LIKE '1%' THEN 1
      WHEN urgencia LIKE '2%' THEN 2
      WHEN urgencia LIKE '3%' THEN 3
      WHEN urgencia IS NULL OR urgencia = '' THEN 5
      ELSE 4
    END)
  `, params);
  return r.rows;
}

// ============================================================
// CANAIS
// ============================================================

export async function getByCanal(visao, from, to) {
  const grupo = resolveEquipeGrupo(visao);
  const equipes = grupo === "Consultoria" ? ["Consultoria", "Comercial"] : ["Desenvolvimento"];
  const ph = equipes.map((_, i) => `$${i + 1}`).join(",");
  const params = [...equipes];
  const conditions = [`equipe IN (${ph})`, `origem IS NOT NULL`, `origem != ''`, `situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'`, `status_ticket <> 'Cancelado'`];

  if (from) { params.push(from); conditions.push(`aberto_em >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`aberto_em <= $${params.length}`); }

  const r = await pool.query(`
    SELECT origem AS name, COUNT(*) AS value
    FROM tickets WHERE ${conditions.join(" AND ")}
    GROUP BY origem ORDER BY value DESC
  `, params);
  return r.rows;
}

// ============================================================
// AGUARDANDO
// ============================================================

export async function getAguardando(visao) {
  const grupo = resolveEquipeGrupo(visao);
  const r = await pool.query(`
    SELECT motivo, SUM(total) AS value
    FROM vw_kpi_aguardando
    WHERE equipe_grupo = $1
    GROUP BY motivo
    ORDER BY value DESC
  `, [grupo]);
  return r.rows;
}

// ============================================================
// TICKETS POR DIA
// ============================================================

export async function getByDia(visao, from, to) {
  const grupo = resolveEquipeGrupo(visao);
  const conditions = ["equipe_grupo = $1"];
  const params = [grupo];

  if (from) { params.push(from); conditions.push(`dia >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`dia <= $${params.length}`); }

  const r = await pool.query(`
    SELECT dia AS date, dia_label AS label, dia_semana, SUM(total) AS total
    FROM vw_kpi_tickets_dia
    WHERE ${conditions.join(" AND ")}
    GROUP BY dia, dia_label, dia_semana, dia_semana_num
    ORDER BY dia
  `, params);
  return r.rows;
}

// ============================================================
// SUPORTE VS DESENVOLVIMENTO
// ============================================================

export async function getSuporteVsDev() {
  const r = await pool.query(`
    SELECT
      CASE
        WHEN categoria = 'BUG (Erros)' THEN 'BUG'
        WHEN categoria IN ('Dúvidas','Incidentes (Instabilidades)') THEN 'Incidentes'
        WHEN categoria = 'Solicitações de Serviço' THEN 'Solic. Servico'
        WHEN categoria IN ('Sugestão de Melhorias','Novas Funcionalidades') THEN 'Melhorias'
        WHEN categoria LIKE 'Infra%' OR categoria LIKE '%Parametr%' THEN 'Infra'
        ELSE 'Outros'
      END AS categoria_agrupada,
      COUNT(*) AS total
    FROM tickets
    WHERE equipe IN ('Consultoria','Comercial')
      AND status = 'Aguardando'
      AND justificativa IN ('Análise Desenv.','Desenvolvimento','Retorno do Desenvolvimento','Liberação de versão','Análise')
      AND situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'
      AND status_ticket <> 'Cancelado'
    GROUP BY 1
    ORDER BY MIN(CASE
      WHEN categoria = 'BUG (Erros)' THEN 1
      WHEN categoria IN ('Dúvidas','Incidentes (Instabilidades)') THEN 2
      WHEN categoria = 'Solicitações de Serviço' THEN 3
      WHEN categoria IN ('Sugestão de Melhorias','Novas Funcionalidades') THEN 4
      WHEN categoria LIKE 'Infra%' OR categoria LIKE '%Parametr%' THEN 5
      ELSE 6
    END)
  `);
  return r.rows;
}

// ============================================================
// METRICAS DE ATENDIMENTO (FRT, FCR, SLA Conformidade)
// ============================================================

export async function getMetricasAtendimento(visao, from, to) {
  const grupo = resolveEquipeGrupo(visao);
  const equipes = grupo === "Consultoria" ? ["Consultoria", "Comercial"] : ["Desenvolvimento"];
  const ph = equipes.map((_, i) => `$${i + 1}`).join(",");
  const params = [...equipes];
  const conditions = [
    `equipe IN (${ph})`,
    `situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'`,
    `status_ticket <> 'Cancelado'`,
    `(NOT COALESCE(is_moreflex, false) OR equipe != 'Desenvolvimento')`,
  ];

  if (from) { params.push(from); conditions.push(`aberto_em >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`aberto_em <= $${params.length}`); }

  const r = await pool.query(`
    SELECT
      -- FRT
      COUNT(*) FILTER (WHERE primeira_resposta_em IS NOT NULL AND tempo_primeira_resposta_min > 0) AS frt_total,
      ROUND(AVG(CASE WHEN tempo_primeira_resposta_min > 0 THEN tempo_primeira_resposta_min END)::NUMERIC / 60, 1) AS frt_medio_horas,
      ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY tempo_primeira_resposta_min) FILTER (WHERE tempo_primeira_resposta_min > 0)::NUMERIC / 60, 1) AS frt_mediana_horas,

      -- FCR
      COUNT(*) FILTER (WHERE fcr_bool = true) AS fcr_sim,
      COUNT(*) FILTER (WHERE status_ticket = 'Resolvido') AS fcr_total_resolvidos,
      ROUND(
        COUNT(*) FILTER (WHERE fcr_bool = true)::NUMERIC
        / NULLIF(COUNT(*) FILTER (WHERE status_ticket = 'Resolvido'), 0)::NUMERIC * 100, 1
      ) AS fcr_percentual,

      -- SLA Conformidade
      COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido') AND resolvido_em IS NOT NULL AND vencimento_em IS NOT NULL AND resolvido_em <= vencimento_em) AS sla_dentro,
      COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido') AND resolvido_em IS NOT NULL AND vencimento_em IS NOT NULL AND resolvido_em > vencimento_em) AS sla_fora,
      COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido') AND resolvido_em IS NOT NULL AND vencimento_em IS NOT NULL) AS sla_total,
      ROUND(
        COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido') AND resolvido_em IS NOT NULL AND vencimento_em IS NOT NULL AND resolvido_em <= vencimento_em)::NUMERIC
        / NULLIF(COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido') AND resolvido_em IS NOT NULL AND vencimento_em IS NOT NULL), 0)::NUMERIC * 100, 1
      ) AS sla_conformidade,

      -- Reaberturas
      COUNT(*) FILTER (WHERE reaberto_em IS NOT NULL) AS reabertos,

      -- TMA
      ROUND(AVG(CASE WHEN tempo_vida_dias > 0 THEN tempo_vida_dias END)::NUMERIC, 1) AS tma_dias

    FROM tickets
    WHERE ${conditions.join(" AND ")}
  `, params);
  return r.rows[0];
}

// ============================================================
// EVOLUCAO SEMANAL DE METRICAS
// ============================================================

export async function getMetricasPorSemana(visao, from, to) {
  const grupo = resolveEquipeGrupo(visao);
  const equipes = grupo === "Consultoria" ? ["Consultoria", "Comercial"] : ["Desenvolvimento"];
  const ph = equipes.map((_, i) => `$${i + 1}`).join(",");
  const params = [...equipes];
  const conditions = [
    `equipe IN (${ph})`,
    `situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'`,
    `status_ticket <> 'Cancelado'`,
    `(NOT COALESCE(is_moreflex, false) OR equipe != 'Desenvolvimento')`,
    `aberto_em IS NOT NULL`,
  ];

  if (from) { params.push(from); conditions.push(`aberto_em >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`aberto_em <= $${params.length}`); }

  const r = await pool.query(`
    SELECT
      DATE_TRUNC('week', aberto_em)::DATE AS semana,
      TO_CHAR(DATE_TRUNC('week', aberto_em), 'DD/MM') || ' a ' || TO_CHAR(DATE_TRUNC('week', aberto_em) + INTERVAL '6 days', 'DD/MM') AS label,
      COUNT(*) AS total,
      COUNT(*) FILTER (WHERE status_ticket NOT IN ('Fechado','Resolvido')) AS abertos,
      COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido')) AS encerrados,
      ROUND(COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido'))::NUMERIC
            / NULLIF(COUNT(*), 0)::NUMERIC * 100, 1) AS taxa_resolucao,
      ROUND(AVG(CASE WHEN tempo_vida_dias > 0 THEN tempo_vida_dias END)::NUMERIC, 1) AS tma_dias,
      ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY tempo_primeira_resposta_min) FILTER (WHERE tempo_primeira_resposta_min > 0)::NUMERIC / 60, 1) AS frt_horas,
      COUNT(*) FILTER (WHERE fcr_bool = true) AS fcr_sim,
      COUNT(*) FILTER (WHERE status_ticket = 'Resolvido') AS fcr_total,
      ROUND(
        COUNT(*) FILTER (WHERE fcr_bool = true)::NUMERIC
        / NULLIF(COUNT(*) FILTER (WHERE status_ticket = 'Resolvido'), 0)::NUMERIC * 100, 1
      ) AS fcr_pct,
      COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido') AND resolvido_em IS NOT NULL AND vencimento_em IS NOT NULL AND resolvido_em <= vencimento_em) AS sla_dentro,
      COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido') AND resolvido_em IS NOT NULL AND vencimento_em IS NOT NULL) AS sla_total,
      ROUND(
        COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido') AND resolvido_em IS NOT NULL AND vencimento_em IS NOT NULL AND resolvido_em <= vencimento_em)::NUMERIC
        / NULLIF(COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido') AND resolvido_em IS NOT NULL AND vencimento_em IS NOT NULL), 0)::NUMERIC * 100, 1
      ) AS sla_pct,
      COUNT(*) FILTER (WHERE reaberto_em IS NOT NULL) AS reaberturas,
      ROUND(COUNT(*)::NUMERIC
            / NULLIF(COUNT(DISTINCT aberto_em::DATE) FILTER (WHERE EXTRACT(DOW FROM aberto_em) BETWEEN 1 AND 5), 0)::NUMERIC, 1) AS media_dia_util
    FROM tickets
    WHERE ${conditions.join(" AND ")}
    GROUP BY DATE_TRUNC('week', aberto_em)::DATE,
      TO_CHAR(DATE_TRUNC('week', aberto_em), 'DD/MM') || ' a ' || TO_CHAR(DATE_TRUNC('week', aberto_em) + INTERVAL '6 days', 'DD/MM')
    ORDER BY semana
  `, params);
  return r.rows;
}

// ============================================================
// DEV SLA
// ============================================================

export async function getDevSLA() {
  const r = await pool.query(`
    SELECT sla_status AS name, SUM(total) AS value, MIN(sla_ordem) AS ord
    FROM vw_kpi_sla
    WHERE equipe_grupo = 'Desenvolvimento'
    GROUP BY sla_status
    ORDER BY ord
  `);
  return r.rows;
}

// ============================================================
// ABERTOS POR AGENTE (com breakdown)
// ============================================================

export async function getAbertosByAgente(visao) {
  const grupo = resolveEquipeGrupo(visao);
  const equipes = grupo === "Consultoria" ? ["Consultoria", "Comercial"] : ["Desenvolvimento"];
  const ph = equipes.map((_, i) => `$${i + 1}`).join(",");
  const params = [...equipes];
  const conditions = [
    `equipe IN (${ph})`,
    `status_ticket NOT IN ('Fechado','Resolvido','Cancelado')`,
    `situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'`,
    `agente IS NOT NULL`, `agente != ''`,
  ];
  // Estado atual: nao filtra por from/to — carga e snapshot da fila hoje.

  const r = await pool.query(`
    SELECT agente AS name,
      COUNT(*) AS total,
      COUNT(*) FILTER (WHERE status_ticket = 'Aguardando') AS aguardando,
      COUNT(*) FILTER (WHERE status_ticket = 'Em atendimento') AS em_atendimento,
      COUNT(*) FILTER (WHERE status_ticket = 'Novo') AS novos,
      COUNT(*) FILTER (WHERE status_ticket LIKE 'Retorno%') AS retorno,
      COUNT(*) FILTER (WHERE vencimento_em < NOW()) AS atrasados
    FROM tickets
    WHERE ${conditions.join(" AND ")}
    GROUP BY agente
    ORDER BY COUNT(*) DESC
  `, params);
  return r.rows;
}

// ============================================================
// ENCERRADOS POR AGENTE
// ============================================================

export async function getEncerradosByAgente(visao, from, to) {
  const grupo = resolveEquipeGrupo(visao);
  const equipes = grupo === "Consultoria" ? ["Consultoria", "Comercial"] : ["Desenvolvimento"];
  const ph = equipes.map((_, i) => `$${i + 1}`).join(",");
  const params = [...equipes];
  const conditions = [`equipe IN (${ph})`, `status_ticket IN ('Fechado','Resolvido')`, `agente != ''`, `situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'`];

  if (from) { params.push(from); conditions.push(`aberto_em >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`aberto_em <= $${params.length}`); }

  const r = await pool.query(`
    SELECT agente AS name,
      COUNT(*) FILTER (WHERE status_ticket = 'Fechado') AS fechado,
      COUNT(*) FILTER (WHERE status_ticket = 'Resolvido') AS resolvido,
      COUNT(*) AS total
    FROM tickets WHERE ${conditions.join(" AND ")}
    GROUP BY agente ORDER BY total DESC
  `, params);
  return r.rows;
}

export async function getEncerradosByAgenteSemanal(visao, from, to) {
  const grupo = resolveEquipeGrupo(visao);
  const equipes = grupo === "Consultoria" ? ["Consultoria", "Comercial"] : ["Desenvolvimento"];
  const ph = equipes.map((_, i) => `$${i + 1}`).join(",");
  const params = [...equipes];
  const conditions = [`equipe IN (${ph})`, `status_ticket IN ('Fechado','Resolvido')`, `agente != ''`, `situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'`];

  if (from) { params.push(from); conditions.push(`aberto_em >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`aberto_em <= $${params.length}`); }

  const r = await pool.query(`
    SELECT
      agente AS name,
      DATE_TRUNC('week', aberto_em)::DATE AS semana_inicio,
      TO_CHAR(DATE_TRUNC('week', aberto_em), 'DD/MM') || '-' || TO_CHAR(DATE_TRUNC('week', aberto_em) + INTERVAL '6 days', 'DD/MM') AS semana,
      COUNT(*) AS total
    FROM tickets WHERE ${conditions.join(" AND ")}
    GROUP BY agente, semana_inicio, semana
    ORDER BY semana_inicio, total DESC
  `, params);
  return r.rows;
}

// ============================================================
// MOREFLEX
// ============================================================

export async function getMoreflex() {
  // Estado atual: mostra todos os tickets Moreflex ativos, sem filtro de periodo.
  const params = [];
  const conditions = [
    `is_moreflex = true`,
    `situacao_ticket IS DISTINCT FROM 'Cancelado - Suporte'`,
    `status_ticket <> 'Cancelado'`,
  ];

  const where = conditions.join(" AND ");

  const [r, categorias, status, tickets, sla, urgencia, aging] = await Promise.all([
    pool.query(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status_ticket NOT IN ('Fechado','Resolvido')) AS abertos,
        COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido')) AS encerrados,
        ROUND(COUNT(*) FILTER (WHERE status_ticket IN ('Fechado','Resolvido'))::NUMERIC
              / NULLIF(COUNT(*), 0)::NUMERIC * 100, 1) AS taxa_resolucao,
        COUNT(*) FILTER (WHERE vencimento_em IS NOT NULL AND vencimento_em < NOW() AND status_ticket NOT IN ('Fechado','Resolvido')) AS vencidos,
        ROUND(AVG(CASE WHEN tempo_vida_dias > 0 THEN tempo_vida_dias END)::NUMERIC, 1) AS tma_dias,
        ROUND(COUNT(*)::NUMERIC
              / NULLIF(COUNT(DISTINCT aberto_em::DATE) FILTER (WHERE EXTRACT(DOW FROM aberto_em) BETWEEN 1 AND 5), 0)::NUMERIC, 1) AS media_dia_util
      FROM tickets WHERE ${where}
    `, params),

    pool.query(`
      SELECT
        CASE
          WHEN categoria = 'BUG (Erros)' THEN 'BUG'
          WHEN categoria IN ('Dúvidas','Incidentes (Instabilidades)') THEN 'Incidentes'
          WHEN categoria = 'Solicitações de Serviço' THEN 'Solic. Servico'
          WHEN categoria IN ('Sugestão de Melhorias','Novas Funcionalidades') THEN 'Melhorias'
          WHEN categoria LIKE 'Infra%' OR categoria LIKE '%Parametr%' THEN 'Infra'
          ELSE 'Outros'
        END AS name,
        COUNT(*) AS total
      FROM tickets WHERE ${where}
        AND status_ticket NOT IN ('Fechado','Resolvido')
      GROUP BY 1 ORDER BY total DESC
    `, params),

    pool.query(`
      SELECT status_ticket AS name, COUNT(*) AS value
      FROM tickets WHERE ${where}
        AND status_ticket NOT IN ('Fechado','Resolvido')
      GROUP BY 1 ORDER BY value DESC
    `, params),

    pool.query(`
      SELECT numero, assunto, status_ticket AS status, categoria, urgencia, agente, aberto_em::DATE, vencimento_em::DATE,
        CASE WHEN vencimento_em IS NOT NULL AND vencimento_em < NOW() AND status_ticket NOT IN ('Fechado','Resolvido') THEN true ELSE false END AS vencido
      FROM tickets WHERE ${where}
        AND status_ticket NOT IN ('Fechado','Resolvido')
      ORDER BY CASE WHEN vencimento_em < NOW() THEN 0 ELSE 1 END, vencimento_em NULLS LAST
    `, params),

    pool.query(`
      SELECT
        CASE
          WHEN vencimento_em IS NULL THEN 'Sem vencimento'
          WHEN vencimento_em < NOW() THEN 'Vencido'
          WHEN vencimento_em <= NOW() + INTERVAL '7 days' THEN 'Vence na semana'
          WHEN vencimento_em <= NOW() + INTERVAL '15 days' THEN 'Vence em 15 dias'
          ELSE 'Vence em 30+ dias'
        END AS name,
        COUNT(*) AS value
      FROM tickets WHERE ${where}
        AND status_ticket NOT IN ('Fechado','Resolvido')
      GROUP BY 1
      ORDER BY MIN(CASE
        WHEN vencimento_em IS NULL THEN 5
        WHEN vencimento_em < NOW() THEN 1
        WHEN vencimento_em <= NOW() + INTERVAL '7 days' THEN 2
        WHEN vencimento_em <= NOW() + INTERVAL '15 days' THEN 3
        ELSE 4
      END)
    `, params),

    // Urgencia (tickets em aberto)
    pool.query(`
      SELECT
        CASE
          WHEN urgencia IS NULL OR urgencia = '' THEN 'Sem urgencia'
          WHEN urgencia LIKE '1%' THEN 'Critico'
          WHEN urgencia LIKE '2%' THEN 'Alta'
          WHEN urgencia LIKE '3%' THEN 'Media'
          ELSE 'Baixa'
        END AS name,
        COUNT(*) AS value
      FROM tickets WHERE ${where}
        AND status_ticket NOT IN ('Fechado','Resolvido')
      GROUP BY 1
      ORDER BY MIN(CASE
        WHEN urgencia LIKE '1%' THEN 1
        WHEN urgencia LIKE '2%' THEN 2
        WHEN urgencia LIKE '3%' THEN 3
        WHEN urgencia IS NULL OR urgencia = '' THEN 5
        ELSE 4
      END)
    `, params),

    // Aging (tempo em aberto em dias corridos desde aberto_em)
    pool.query(`
      SELECT
        CASE
          WHEN EXTRACT(EPOCH FROM (NOW() - aberto_em)) / 86400 <= 7 THEN '0-7 dias'
          WHEN EXTRACT(EPOCH FROM (NOW() - aberto_em)) / 86400 <= 30 THEN '8-30 dias'
          WHEN EXTRACT(EPOCH FROM (NOW() - aberto_em)) / 86400 <= 60 THEN '31-60 dias'
          ELSE '60+ dias'
        END AS name,
        COUNT(*) AS value
      FROM tickets WHERE ${where}
        AND status_ticket NOT IN ('Fechado','Resolvido')
      GROUP BY 1
      ORDER BY MIN(CASE
        WHEN EXTRACT(EPOCH FROM (NOW() - aberto_em)) / 86400 <= 7 THEN 1
        WHEN EXTRACT(EPOCH FROM (NOW() - aberto_em)) / 86400 <= 30 THEN 2
        WHEN EXTRACT(EPOCH FROM (NOW() - aberto_em)) / 86400 <= 60 THEN 3
        ELSE 4
      END)
    `, params),
  ]);

  return {
    summary: r.rows[0],
    categorias: categorias.rows,
    status: status.rows,
    tickets: tickets.rows,
    sla: sla.rows,
    urgencia: urgencia.rows,
    aging: aging.rows,
  };
}

// ============================================================
// DASHBOARD CONSOLIDADO (1 query, todos os KPIs de uma visao)
// ============================================================

/**
 * Retorna TODOS os KPIs de uma visao em uma unica chamada.
 * Substitui as 19 chamadas paralelas do frontend.
 *
 * @param {string} visao - 'consultoria' ou 'desenvolvimento'
 * @param {string} from - Data inicio (opcional)
 * @param {string} to - Data fim (opcional)
 * @returns {object} Todos os KPIs agrupados
 */
export async function getDashboard(visao, from, to) {
  // Executa todas as queries em paralelo
  const [
    summary,
    summaryPeriodo,
    status,
    sla,
    backlog,
    urgencia,
    canais,
    aguardando,
    daily,
    agentes,
  ] = await Promise.all([
    getSummary(visao),
    (from || to) ? getSummaryPeriodo(visao, from, to) : null,
    getByStatus(visao, from, to),
    getSLA(visao),
    getBacklogSemanal(visao, from, to),
    getByUrgencia(visao, from, to),
    getByCanal(visao, from, to),
    getAguardando(visao),
    getByDia(visao, from, to),
    getByAgente(visao, from, to),
  ]);

  const result = {
    summary: (from || to) ? summaryPeriodo : summary,
    summaryGeral: summary,
    status,
    sla,
    backlog,
    urgencia,
    canais,
    aguardando,
    daily,
    agentes,
  };

  // KPIs especificos por visao
  if (visao === "consultoria") {
    const [encerrados, encerradosSemanal, suporteVsDev, abertosPorAgente, metricas] = await Promise.all([
      getEncerradosByAgente(visao, from, to),
      getEncerradosByAgenteSemanal(visao, from, to),
      getSuporteVsDev(),
      getAbertosByAgente(visao),
      getMetricasAtendimento(visao, from, to),
    ]);
    result.encerradosPorAgente = encerrados;
    result.encerradosPorAgenteSemanal = encerradosSemanal;
    result.suporteVsDev = suporteVsDev;
    result.abertosPorAgente = abertosPorAgente;
    result.metricas = metricas;

    // Evolução semanal quando período > 7 dias
    if (from && to) {
      const diffDias = Math.ceil((new Date(to) - new Date(from)) / (1000 * 60 * 60 * 24));
      if (diffDias > 7) {
        result.metricasPorSemana = await getMetricasPorSemana(visao, from, to);
      }
    }
  } else {
    const [devCategoria, devSla, moreflex] = await Promise.all([
      getDevOpenByCategoria(),
      getDevSLA(),
      getMoreflex(),
    ]);
    result.devCategoria = devCategoria;
    result.devSla = devSla;
    result.moreflex = moreflex;
  }

  return result;
}
