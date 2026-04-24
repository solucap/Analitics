import { useState } from "react";
import "./PredictiveAlert.css";

const SEVERITY_CONFIG = {
  alta:  { icon: "\uD83D\uDEA8", badge: "Alta", color: "#ef4444" },
  media: { icon: "\u26A0\uFE0F", badge: "Media", color: "#f59e0b" },
};

export default function PredictiveAlert({ predictions, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);

  if (!predictions || predictions.length === 0) {
    return (
      <div className="pred pred--empty">
        <div className="pred__header-left" style={{ padding: 16 }}>
          <div className="pred__header-icon" style={{ color: "#22c55e" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          </div>
          <div>
            <h3 className="pred__title">Alertas preditivos</h3>
            <p className="pred__sub">Nenhum alerta no momento — tudo sob controle</p>
          </div>
        </div>
      </div>
    );
  }

  const topSeverity = predictions.some(p => p.severity === "alta") ? "alta" : "media";
  const sevColor = SEVERITY_CONFIG[topSeverity].color;

  return (
    <div className={`pred ${open ? "pred--open" : "pred--closed"}`}>
      <button
        type="button"
        className="pred__header"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
      >
        <div className="pred__header-left">
          <div className="pred__header-icon" style={{ color: sevColor }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <div>
            <h3 className="pred__title">Alertas preditivos</h3>
            <p className="pred__sub">
              {predictions.length} {predictions.length === 1 ? "alerta detectado" : "alertas detectados"} por IA
            </p>
          </div>
        </div>
        <span className="pred__chevron" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </span>
      </button>

      {open && (
        <div className="pred__grid">
          {predictions.map(p => {
            const sev = SEVERITY_CONFIG[p.severity] || SEVERITY_CONFIG.media;
            return (
              <div key={p.id} className={`pred__card pred__card--${p.severity}`}>
                <div className="pred__card-top">
                  <span className="pred__card-icon">{sev.icon}</span>
                  <span className="pred__card-badge" style={{ background: `${sev.color}15`, color: sev.color }}>
                    {sev.badge}
                  </span>
                </div>
                {p.highlight && (
                  <div className="pred__card-highlight" style={{ color: sev.color }}>{p.highlight}</div>
                )}
                <div className="pred__card-title">{p.title}</div>
                <p className="pred__card-msg">{p.message}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
