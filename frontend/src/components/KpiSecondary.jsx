import "../dashboard.css";

function delta(curr, prev) {
  const c = Number(curr);
  const p = Number(prev);
  if (!Number.isFinite(c) || !Number.isFinite(p) || p === 0) return null;
  return Math.round(((c - p) / p) * 100);
}

function CmpBadge({ curr, prev, inverse }) {
  const pct = delta(curr, prev);
  if (pct == null || pct === 0) return null;
  const positive = inverse ? pct < 0 : pct > 0;
  const color = positive ? "#22c55e" : "#ef4444";
  const arrow = pct > 0 ? "\u2191" : "\u2193";
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 700,
        color,
        background: `${color}10`,
        padding: "1px 6px",
        borderRadius: 4,
        marginLeft: 6,
      }}
      title="vs periodo comparado"
    >
      {arrow} {Math.abs(pct)}%
    </span>
  );
}

export default function KpiSecondary({ metricas, mediaDia, compareMetricas, compareMediaDia }) {
  if (!metricas) return null;

  const items = [
    { label: "FCR",         value: metricas.fcr_percentual ? `${metricas.fcr_percentual}%` : "--", sub: `${metricas.fcr_sim || 0}/${metricas.fcr_total_resolvidos || 0}`, color: "#22c55e",
      curr: metricas.fcr_percentual, prev: compareMetricas?.fcr_percentual, inverse: false,
      tooltip: "First Contact Resolution — resolvidos na primeira interacao (ate 3 acoes, sem reabertura)" },
    { label: "Reaberturas", value: String(metricas.reabertos || 0), sub: null, color: "#ef4444",
      curr: metricas.reabertos, prev: compareMetricas?.reabertos, inverse: true,
      tooltip: "Tickets reabertos apos resolucao — indica possivel resolucao inadequada" },
    { label: "TMA",         value: metricas.tma_dias ? `${metricas.tma_dias}d` : "--", sub: "tempo medio", color: "#8b5cf6",
      curr: metricas.tma_dias, prev: compareMetricas?.tma_dias, inverse: true,
      tooltip: "Tempo Medio de Atendimento — media de dias entre abertura e resolucao" },
    { label: "Media/dia",   value: String(mediaDia || 0), sub: "dia util", color: "#f59e0b",
      curr: Number(mediaDia), prev: compareMediaDia != null ? Number(compareMediaDia) : null, inverse: false,
      tooltip: "Media de tickets abertos por dia util no periodo" },
  ];

  return (
    <div className="kpi-sec-grid">
      {items.map((it, idx) => (
        <div
          key={it.label}
          className="kpi-sec"
          style={{ animationDelay: `${idx * 40 + 100}ms` }}
          data-tooltip={it.tooltip}
        >
          <div className="kpi-sec__dot" style={{ background: it.color }} />
          <div className="kpi-sec__body">
            <span className="kpi-sec__label">{it.label}</span>
            <span className="kpi-sec__value">
              {it.value}
              <CmpBadge curr={it.curr} prev={it.prev} inverse={it.inverse} />
            </span>
            {it.sub && <span className="kpi-sec__sub">{it.sub}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}
