import "../dashboard.css";

const CARDS = [
  { key: "total", label: "Total de Chamados", color: "#6366f1", icon: "M3 3v18h18M18 9l-5-6-4 8-3-2", inverse: true,
    tooltip: "Quantidade total de tickets no periodo selecionado" },
  { key: "sla",   label: "SLA",               color: "#22c55e", icon: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 6v6l4 2",
    tooltip: "Conformidade com SLA — percentual de tickets encerrados dentro do prazo" },
  { key: "frt",   label: "FRT (1a Resposta)",  color: "#3b82f6", icon: "M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4", inverse: true,
    tooltip: "First Response Time — tempo medio ate a primeira resposta ao cliente" },
  { key: "taxa",  label: "Taxa de Resolucao",  color: "#f59e0b", icon: "M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4L12 14.01l-3-3",
    tooltip: "Percentual de tickets encerrados em relacao ao total" },
];

function KpiIcon({ path, color }) {
  return (
    <div className="kpi-main__icon" style={{ background: `${color}15` }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={path} />
      </svg>
    </div>
  );
}

function calcTrend(curr, prev) {
  const c = Number(curr);
  const p = Number(prev);
  if (!Number.isFinite(c) || !Number.isFinite(p) || p === 0) return null;
  return Math.round(((c - p) / p) * 100);
}

function TrendBadge({ pct, inverse, label = "vs semana anterior" }) {
  if (pct == null || pct === 0) return null;

  const positive = inverse ? pct < 0 : pct > 0;
  const color = positive ? "#22c55e" : "#ef4444";
  const arrow = pct > 0 ? "\u2191" : "\u2193";

  return (
    <div className="kpi-main__trend-row">
      <span className="kpi-main__trend" style={{ color, background: `${color}10` }}>
        {arrow} {Math.abs(pct)}%
      </span>
      <span className="kpi-main__trend-label">{label}</span>
    </div>
  );
}

export default function KpiMain({ summary, metricas, metricasSemana, loading, compareSummary, compareMetricas }) {
  if (!summary) return null;

  const prev = metricasSemana?.length >= 2 ? metricasSemana[metricasSemana.length - 2] : null;
  const curr = metricasSemana?.length >= 2 ? metricasSemana[metricasSemana.length - 1] : null;

  const cmp = (currVal, prevVal) => calcTrend(currVal, prevVal);

  const values = {
    total: {
      fmt: String(summary.total),
      trend: calcTrend(curr?.total, prev?.total),
      cmpTrend: compareSummary ? cmp(Number(summary.total), Number(compareSummary.total)) : null,
    },
    sla: {
      fmt: metricas?.sla_conformidade ? `${metricas.sla_conformidade}%` : "--",
      trend: calcTrend(curr?.sla_pct, prev?.sla_pct),
      cmpTrend: compareMetricas ? cmp(Number(metricas?.sla_conformidade), Number(compareMetricas?.sla_conformidade)) : null,
    },
    frt: {
      fmt: metricas?.frt_medio_horas ? `${metricas.frt_medio_horas}h` : "--",
      trend: calcTrend(curr?.frt_horas, prev?.frt_horas),
      cmpTrend: compareMetricas ? cmp(Number(metricas?.frt_medio_horas), Number(compareMetricas?.frt_medio_horas)) : null,
    },
    taxa: {
      fmt: `${summary.taxa_resolucao || 0}%`,
      trend: calcTrend(curr?.taxa_resolucao, prev?.taxa_resolucao),
      cmpTrend: compareSummary ? cmp(Number(summary.taxa_resolucao), Number(compareSummary.taxa_resolucao)) : null,
    },
  };

  return (
    <div className={`kpi-main-grid ${loading ? "kpi-main-grid--loading" : ""}`}>
      {CARDS.map((c, idx) => {
        const v = values[c.key];
        return (
          <div
            key={c.key}
            className="kpi-main"
            style={{ "--kpi-accent": c.color, animationDelay: `${idx * 60}ms` }}
            data-tooltip={c.tooltip}
          >
            <div className="kpi-main__top">
              <KpiIcon path={c.icon} color={c.color} />
              <span className="kpi-main__label">{c.label}</span>
            </div>
            <span className="kpi-main__value">{v.fmt}</span>
            <TrendBadge pct={v.trend} inverse={c.inverse} />
            <TrendBadge pct={v.cmpTrend} inverse={c.inverse} label="vs periodo comparado" />
          </div>
        );
      })}
    </div>
  );
}
