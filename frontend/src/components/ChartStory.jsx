import "./ChartStory.css";

const getSeverityConfig = (severity) => {
  switch (severity) {
    case "alta":
      return { border: "#ef4444", bg: "#fff1f2", color: "#dc2626", label: "CRITICO" };
    case "media":
      return { border: "#f59e0b", bg: "#fffbeb", color: "#d97706", label: "ATENCAO" };
    case "ok":
      return { border: "#22c55e", bg: "#f0fdf4", color: "#16a34a", label: "POSITIVO" };
    default:
      return { border: "#6366f1", bg: "#f8fafc", color: "#4f46e5", label: "INFORMATIVO" };
  }
};

export default function ChartStory({ title, insight, action, severity = "info", children }) {
  const cfg = getSeverityConfig(severity);

  return (
    <div className={`cs cs--${severity}`} style={{ "--cs-border": cfg.border }}>
      <div className="cs__header">
        <div className="cs__header-left">
          <h3 className="cs__title">{title}</h3>
          {insight && <p className="cs__insight">{insight}</p>}
        </div>
        <span className="cs__badge" style={{ color: cfg.color, background: cfg.bg }}>
          {cfg.label}
        </span>
      </div>

      <div className="cs__chart">
        {children}
      </div>

      {action && (
        <div className="cs__action" style={{ borderColor: `${cfg.border}30` }}>
          <span className="cs__action-icon">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={cfg.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
          </span>
          <span className="cs__action-text">{action}</span>
        </div>
      )}
    </div>
  );
}
