import { useState } from "react";
import "./InsightCard.css";

// ── Icons ───────────────────────────────────────────────

const IconSpark = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </svg>
);

const IconArrow = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="5" y1="12" x2="19" y2="12" />
    <polyline points="12 5 19 12 12 19" />
  </svg>
);

// ── Parser ──────────────────────────────────────────────

function stripMd(text) {
  return text
    .replace(/^#{1,4}\s*/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/^[-*]\s+/gm, "")
    .replace(/^\d+\.\s+/gm, "")
    .trim();
}

const JUNK_PATTERNS = [
  "relatório executivo", "relatorio executivo", "análise de suporte",
  "analise de suporte", "---", "***", "===", "conclusão", "conclusao",
  "considerações finais", "consideracoes finais", "problema identificado",
  "analise de impacto", "acao recomendada",
];

function isJunk(text) {
  const t = text.toLowerCase().trim();
  if (t.length < 4) return true;
  if (t === "insight" || t === "insights" || t === "analise") return true;
  if (JUNK_PATTERNS.some(j => t === j || t.startsWith(j))) return true;
  if (/^[-=*]{3,}$/.test(t)) return true;
  return false;
}

const BADGE_MAP = {
  problema: { badge: "CRITICO",      badgeColor: "#dc2626", badgeBg: "#fef2f2", accent: "#ef4444" },
  impacto:  { badge: "ATENCAO",      badgeColor: "#d97706", badgeBg: "#fffbeb", accent: "#f59e0b" },
  acao:     { badge: "OPORTUNIDADE", badgeColor: "#16a34a", badgeBg: "#f0fdf4", accent: "#22c55e" },
};

function classifyBlock(title) {
  const t = title.toLowerCase();
  if (t.includes("problema") || t.includes("critic") || t.includes("gargalo") || t.includes("risco") || t.includes("alert") || t.includes("principal"))
    return { type: "problema" };
  if (t.includes("recomend") || t.includes("sugest") || t.includes("ação") || t.includes("acao") || t.includes("melhor") || t.includes("prática"))
    return { type: "acao" };
  return { type: "impacto" };
}

const TYPE_ORDER = { problema: 0, impacto: 1, acao: 2 };

function parseAnalysis(raw) {
  if (!raw) return [];

  const cleaned = stripMd(raw);
  const lines = cleaned.split("\n").filter(l => l.trim());

  const blocks = [];
  let current = null;

  for (const line of lines) {
    const stripped = line.trim();
    if (isJunk(stripped)) continue;

    const numbered = stripped.match(/^(\d+)[.)]\s*(.+)/);
    const isTitle = numbered || (stripped.length < 80 && !stripped.includes(",") && stripped.endsWith(":"));

    if (isTitle) {
      if (current && current.items.length > 0) blocks.push(current);
      const title = stripped.replace(/:$/, "");
      const cleanTitle = stripMd(numbered ? numbered[2] : title);
      if (isJunk(cleanTitle)) { current = null; continue; }
      current = { title: cleanTitle, ...classifyBlock(cleanTitle), items: [] };
    } else if (current) {
      if (stripped) current.items.push(stripped);
    } else if (stripped.length > 15) {
      blocks.push({ title: null, ...classifyBlock(stripped), items: [stripped] });
    }
  }
  if (current && current.items.length > 0) blocks.push(current);

  const valid = blocks.filter(b => b.items.length > 0);
  valid.sort((a, b) => (TYPE_ORDER[a.type] ?? 1) - (TYPE_ORDER[b.type] ?? 1));

  if (valid.length === 0 && lines.length > 0) {
    const useful = lines.filter(l => !isJunk(l) && l.trim().length > 15);
    if (useful.length > 0) {
      valid.push({ title: "Analise geral", type: "impacto", items: useful });
    }
  }

  return valid;
}

function extractHighlight(items) {
  for (const item of items) {
    const m = item.match(/(\d+[.,]?\d*\s*%)/);
    if (m) return m[1];
  }
  for (const item of items) {
    const m = item.match(/(\d+[.,]?\d*\s*(?:dias|horas|h|d))/i);
    if (m) return m[1];
  }
  return null;
}

function highlightMetrics(text) {
  const parts = text.split(/(\d+[.,]?\d*\s*%|\d+[.,]?\d*\s*(?:dias|horas|tickets|chamados|h|d))/gi);
  return parts.map((part, i) => {
    if (/\d/.test(part) && /[%hd]|dias|horas|tickets|chamados/i.test(part)) {
      return <span key={i} className="ip-metric">{part}</span>;
    }
    return part;
  });
}

// Extrai uma acao do bloco (procura frases com verbos imperativos)
function extractAction(items) {
  for (const item of items) {
    const t = item.toLowerCase();
    if (t.includes("recomend") || t.includes("implement") || t.includes("considere") || t.includes("prioriz") || t.includes("aument") || t.includes("reduz") || t.includes("contrat") || t.includes("reforc"))
      return item;
  }
  return null;
}

// ── Component ───────────────────────────────────────────

export default function InsightCard({ analysis, loading, onAnalyze, hasData, error, totalTickets, defaultOpen = false }) {
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(defaultOpen);

  if (!hasData) return null;

  const isApiError = analysis && analysis.startsWith("Erro IA:");
  const hasError = !!error || isApiError;
  const blocks = (!hasError && analysis) ? parseAnalysis(analysis) : [];

  const hero = blocks.length > 0 ? blocks[0] : null;
  const secondary = blocks.slice(1);
  const maxCards = 6;
  const visibleCards = expanded ? secondary : secondary.slice(0, maxCards);
  const hasMore = secondary.length > maxCards;

  return (
    <div className={`ip-container ${open ? "ip-container--open" : "ip-container--closed"}`}>
      {/* ── Header (clicavel) ── */}
      <div
        className="ip-header"
        onClick={() => setOpen(o => !o)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(o => !o); } }}
        style={{ cursor: "pointer" }}
      >
        <div className="ip-header__left">
          <div className="ip-header__icon"><IconSpark /></div>
          <div>
            <h3 className="ip-header__title">Insights inteligentes</h3>
            <p className="ip-header__sub">
              {blocks.length > 0
                ? `${blocks.length} insights extraidos de ${totalTickets || 0} chamados`
                : "Analise gerada por IA com base nos seus dados"}
            </p>
          </div>
        </div>
        <div className="ip-header__right">
          <button
            className="ip-header__btn"
            onClick={(e) => { e.stopPropagation(); if (!open) setOpen(true); onAnalyze(); }}
            disabled={loading}
          >
            {loading ? "Analisando..." : "Gerar insights"}
          </button>
          <span className="ip-chevron" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </span>
        </div>
      </div>

      {open && <div className="ip-body">

      {/* ── Loading ── */}
      {loading && (
        <div className="ip-loading">
          <div className="ip-loading__spinner" />
          <p>Analisando sua operacao...</p>
        </div>
      )}

      {/* ── Error ── */}
      {!loading && hasError && (
        <div className="ip-error">
          Nao foi possivel gerar insights agora. Tente novamente.
        </div>
      )}

      {/* ── Hero + Grid ── */}
      {!loading && !hasError && hero && (() => {
        const cfg = BADGE_MAP[hero.type] || BADGE_MAP.impacto;
        const highlight = extractHighlight(hero.items);
        const action = extractAction(hero.items);
        const desc = hero.items.filter(i => i !== action);

        return (
          <>
            {/* HERO CARD */}
            <div className={`ip-hero ip-hero--${hero.type}`}>
              <div className="ip-hero__top">
                <span className="ip-badge" style={{ color: cfg.badgeColor, background: cfg.badgeBg }}>
                  {cfg.badge}
                </span>
              </div>

              <div className="ip-hero__body">
                <div className="ip-hero__left">
                  {highlight && (
                    <div className="ip-hero__highlight" style={{ color: cfg.accent }}>{highlight}</div>
                  )}
                  <h4 className="ip-hero__title">{hero.title || "Ponto de atencao"}</h4>
                  {desc.length > 0 && (
                    <div className="ip-hero__desc">
                      {desc.slice(0, 3).map((item, i) => (
                        <p key={i}>{highlightMetrics(item)}</p>
                      ))}
                    </div>
                  )}
                </div>
                {action && (
                  <div className="ip-hero__action">
                    <span className="ip-hero__action-label">Acao recomendada</span>
                    <p className="ip-hero__action-text">{highlightMetrics(action)}</p>
                  </div>
                )}
              </div>
            </div>

            {/* GRID SECUNDARIO */}
            {visibleCards.length > 0 && (
              <div className="ip-grid">
                {visibleCards.map((block, i) => {
                  const bcfg = BADGE_MAP[block.type] || BADGE_MAP.impacto;
                  const bHighlight = extractHighlight(block.items);

                  return (
                    <div key={i} className={`ip-card ip-card--${block.type}`}>
                      <span className="ip-badge ip-badge--sm" style={{ color: bcfg.badgeColor, background: bcfg.badgeBg }}>
                        {bcfg.badge}
                      </span>
                      {bHighlight && (
                        <div className="ip-card__highlight" style={{ color: bcfg.accent }}>{bHighlight}</div>
                      )}
                      <h5 className="ip-card__title">{block.title || bcfg.badge}</h5>
                      <div className="ip-card__body">
                        {block.items.slice(0, 3).map((item, j) => (
                          <p key={j}>{highlightMetrics(item)}</p>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {hasMore && (
              <div className="ip-more">
                <button onClick={() => setExpanded(!expanded)}>
                  {expanded ? "Mostrar resumo" : <>Ver relatorio completo <IconArrow /></>}
                </button>
              </div>
            )}
          </>
        );
      })()}

      {/* ── Empty ── */}
      {!loading && !hasError && !analysis && (
        <div className="ip-empty">
          <p className="ip-empty__title">Nenhum insight gerado ainda</p>
          <p className="ip-empty__sub">Clique em "Gerar insights" para a IA analisar seus dados</p>
        </div>
      )}
      </div>}
    </div>
  );
}
