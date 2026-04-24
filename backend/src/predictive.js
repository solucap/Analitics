/**
 * predictive.js — IA Preditiva
 * Analisa tendencias semanais e gera previsoes de problemas operacionais.
 * Usa dados reais do banco via kpi.repository.
 */

import * as kpi from "./kpi.repository.js";
import log from "./logger.js";

/**
 * Calcula tendencia linear simples (slope) de um array de valores.
 * Retorno positivo = crescendo, negativo = caindo.
 */
function calculateTrend(values) {
  const n = values.length;
  if (n < 2) return 0;

  const xMean = (n - 1) / 2;
  const yMean = values.reduce((s, v) => s + v, 0) / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - xMean) * (values[i] - yMean);
    den += (i - xMean) ** 2;
  }

  return den === 0 ? 0 : num / den;
}

/**
 * Busca dados historicos reais das ultimas semanas.
 */
async function getHistoricalData(visao = "consultoria") {
  const weeks = await kpi.getMetricasPorSemana(visao);

  // Pegar ultimas 6 semanas (ou o que tiver)
  const recent = weeks.slice(-6);

  return {
    sla: recent.map(w => Number(w.sla_pct || 0)),
    total: recent.map(w => Number(w.total || 0)),
    abertos: recent.map(w => Number(w.abertos || 0)),
    frt: recent.map(w => Number(w.frt_horas || 0)),
    tma: recent.map(w => Number(w.tma_dias || 0)),
    fcr: recent.map(w => Number(w.fcr_pct || 0)),
    reaberturas: recent.map(w => Number(w.reaberturas || 0)),
    weeks: recent,
  };
}

/**
 * Gera previsoes baseadas nas tendencias.
 */
export async function generatePredictions(visao = "consultoria") {
  const data = await getHistoricalData(visao);
  const predictions = [];

  if (data.weeks.length < 2) {
    return predictions;
  }

  const lastWeek = data.weeks[data.weeks.length - 1];
  const prevWeek = data.weeks[data.weeks.length - 2];

  // 1. SLA em queda
  const slaTrend = calculateTrend(data.sla);
  const lastSla = data.sla[data.sla.length - 1];
  if (slaTrend < -1 && lastSla > 0) {
    const projected = Math.max(0, lastSla + slaTrend).toFixed(1);
    predictions.push({
      id: "sla_drop",
      type: "problema",
      severity: lastSla < 90 ? "alta" : "media",
      highlight: `SLA ${lastSla}%`,
      title: "SLA em queda",
      message: `Tendencia de queda de ${Math.abs(slaTrend).toFixed(1)}pp/semana. Projecao: ${projected}% na proxima semana.`,
      metric: lastSla,
      trend: slaTrend,
    });
  }

  // 2. Backlog crescendo
  const openTrend = calculateTrend(data.abertos);
  const lastOpen = data.abertos[data.abertos.length - 1];
  const prevOpen = data.abertos.length >= 2 ? data.abertos[data.abertos.length - 2] : 0;
  if (openTrend > 2 && lastOpen > prevOpen) {
    predictions.push({
      id: "backlog_growth",
      type: "problema",
      severity: openTrend > 5 ? "alta" : "media",
      highlight: `${lastOpen} abertos`,
      title: "Backlog crescendo",
      message: `Volume de chamados em aberto aumentou ${Math.round(openTrend)} por semana. Risco de acumulo.`,
      metric: lastOpen,
      trend: openTrend,
    });
  }

  // 3. FRT subindo
  const frtTrend = calculateTrend(data.frt);
  const lastFrt = data.frt[data.frt.length - 1];
  if (frtTrend > 1 && lastFrt > 0) {
    predictions.push({
      id: "frt_delay",
      type: "impacto",
      severity: lastFrt > 48 ? "alta" : "media",
      highlight: `FRT ${lastFrt}h`,
      title: "Resposta lenta",
      message: `Tempo de primeira resposta subiu ${Math.abs(frtTrend).toFixed(1)}h/semana. Tendencia de piora.`,
      metric: lastFrt,
      trend: frtTrend,
    });
  }

  // 4. FCR caindo
  const fcrTrend = calculateTrend(data.fcr);
  const lastFcr = data.fcr[data.fcr.length - 1];
  if (fcrTrend < -1 && lastFcr > 0) {
    predictions.push({
      id: "fcr_drop",
      type: "impacto",
      severity: "media",
      highlight: `FCR ${lastFcr}%`,
      title: "Resolucao no 1o contato caindo",
      message: `FCR caiu ${Math.abs(fcrTrend).toFixed(1)}pp/semana. Mais tickets precisam de multiplas interacoes.`,
      metric: lastFcr,
      trend: fcrTrend,
    });
  }

  // 5. Reaberturas subindo
  const reabTrend = calculateTrend(data.reaberturas);
  const lastReab = data.reaberturas[data.reaberturas.length - 1];
  if (reabTrend > 0.5 && lastReab > 0) {
    predictions.push({
      id: "reopen_rise",
      type: "impacto",
      severity: lastReab > 10 ? "alta" : "media",
      highlight: `${lastReab} reaberturas`,
      title: "Reaberturas em alta",
      message: `Tickets reabertos aumentaram. Possivel problema na qualidade das resolucoes.`,
      metric: lastReab,
      trend: reabTrend,
    });
  }

  // 6. Volume de chamados explodindo
  const totalTrend = calculateTrend(data.total);
  const lastTotal = Number(lastWeek.total);
  const prevTotal = Number(prevWeek.total);
  if (totalTrend > 5 && lastTotal > prevTotal * 1.15) {
    const pct = Math.round(((lastTotal - prevTotal) / prevTotal) * 100);
    predictions.push({
      id: "volume_spike",
      type: "problema",
      severity: pct > 30 ? "alta" : "media",
      highlight: `+${pct}% chamados`,
      title: "Pico de demanda",
      message: `Volume de chamados cresceu ${pct}% em relacao a semana anterior. Considere reforco na equipe.`,
      metric: lastTotal,
      trend: totalTrend,
    });
  }

  // Ordenar por severidade (alta primeiro)
  predictions.sort((a, b) => (a.severity === "alta" ? 0 : 1) - (b.severity === "alta" ? 0 : 1));

  log.info({ count: predictions.length, visao }, "Previsoes geradas");

  return predictions;
}
