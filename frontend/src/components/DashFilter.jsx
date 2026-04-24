import { useEffect, useRef, useState } from "react";
import "../dashboard.css";

/* ============ Helpers de data ============ */
const iso = (d) => d.toISOString().slice(0, 10);
const brDate = (s) => {
  if (!s) return "";
  const [y, m, d] = s.split("-");
  return `${d}/${m}/${y}`;
};

const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const startOfWeek = (d) => {
  const x = new Date(d);
  const dow = x.getDay();
  x.setDate(x.getDate() - (dow === 0 ? 6 : dow - 1));
  return x;
};
const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
const endOfMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
const startOfYear = (d) => new Date(d.getFullYear(), 0, 1);

const diffDays = (fromIso, toIso) => {
  if (!fromIso || !toIso) return 0;
  const f = new Date(fromIso);
  const t = new Date(toIso);
  return Math.round((t - f) / 86400000) + 1;
};

function useClickOutside(ref, onClose) {
  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [ref, onClose]);
}

/* ============ Presets de período ============ */
function buildPeriodPresets() {
  const today = new Date();
  return [
    { key: "hoje",       label: "Hoje",             from: today, to: today },
    { key: "ontem",      label: "Ontem",            from: addDays(today, -1), to: addDays(today, -1) },
    { key: "ult7",       label: "Ultimos 7 dias",   from: addDays(today, -6), to: today },
    { key: "ult30",      label: "Ultimos 30 dias",  from: addDays(today, -29), to: today },
    { key: "ult90",      label: "Ultimos 90 dias",  from: addDays(today, -89), to: today },
    { key: "semana",     label: "Esta semana",      from: startOfWeek(today), to: today },
    { key: "mes",        label: "Este mes",         from: startOfMonth(today), to: today },
    { key: "mesPassado", label: "Mes passado",      from: startOfMonth(addDays(startOfMonth(today), -1)), to: endOfMonth(addDays(startOfMonth(today), -1)) },
    { key: "ytd",        label: "Este ano (YTD)",   from: startOfYear(today), to: today },
  ];
}

/* ============ Presets de comparação (dependem do período principal) ============ */
function buildComparePresets(from, to) {
  if (!from || !to) return [];
  const f = new Date(from);
  const t = new Date(to);
  const len = diffDays(from, to);

  const anterior = {
    key: "anterior",
    label: "Periodo anterior",
    sub: `mesma dura\u00e7\u00e3o (${len}d) imediatamente antes`,
    from: iso(addDays(f, -len)),
    to: iso(addDays(f, -1)),
  };

  // Semana anterior só faz sentido se o range começar numa segunda-feira
  const semanaAnt = {
    key: "semanaAnt",
    label: "Semana anterior",
    sub: "desloca 7 dias para tr\u00e1s",
    from: iso(addDays(f, -7)),
    to: iso(addDays(t, -7)),
  };

  const mesAntIni = new Date(f.getFullYear(), f.getMonth() - 1, f.getDate());
  const mesAntFim = new Date(t.getFullYear(), t.getMonth() - 1, t.getDate());
  const mesAnt = {
    key: "mesAnt",
    label: "Mes anterior",
    sub: "desloca 1 m\u00eas para tr\u00e1s",
    from: iso(mesAntIni),
    to: iso(mesAntFim),
  };

  const anoAnt = {
    key: "anoAnt",
    label: "Ano anterior",
    sub: "mesmo per\u00edodo no ano passado",
    from: iso(new Date(f.getFullYear() - 1, f.getMonth(), f.getDate())),
    to: iso(new Date(t.getFullYear() - 1, t.getMonth(), t.getDate())),
  };

  return [anterior, semanaAnt, mesAnt, anoAnt];
}

/* ============ Componente principal ============ */
export default function DashFilter({
  from, to, setFrom, setTo,
  compareFrom, compareTo, setCompareFrom, setCompareTo,
  onFilter, onClear,
  totalTickets = 0,
  loading = false,
}) {
  const [open, setOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const wrapRef = useRef(null);
  const compareRef = useRef(null);

  useClickOutside(wrapRef, () => setOpen(false));
  useClickOutside(compareRef, () => setCompareOpen(false));

  const periodPresets = buildPeriodPresets();
  const comparePresets = buildComparePresets(from, to);
  const hasCompare = !!(compareFrom && compareTo);
  const len = diffDays(from, to);

  const mainLabel = from && to
    ? (from === to ? brDate(from) : `${brDate(from)} \u2192 ${brDate(to)}`)
    : "Selecionar periodo";

  const applyPreset = (p) => {
    setFrom(iso(p.from));
    setTo(iso(p.to));
    setCompareFrom(""); setCompareTo("");
    setOpen(false);
  };

  const applyComparePreset = (cp) => {
    setCompareFrom(cp.from);
    setCompareTo(cp.to);
    setCompareOpen(false);
  };

  const clearCompare = () => {
    setCompareFrom(""); setCompareTo("");
  };

  const clearAll = () => {
    setFrom(""); setTo("");
    setCompareFrom(""); setCompareTo("");
    onClear && onClear();
  };

  return (
    <div className="period-bar">
      {/* ====== BOTAO PRINCIPAL + DROPDOWN ====== */}
      <div className="period-bar__main-wrap" ref={wrapRef}>
        <button
          type="button"
          className={`period-bar__main ${open ? "period-bar__main--open" : ""}`}
          onClick={() => setOpen(o => !o)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8"  y1="2" x2="8"  y2="6" />
            <line x1="3"  y1="10" x2="21" y2="10" />
          </svg>
          <span className="period-bar__main-label">{mainLabel}</span>
          {from && to && (
            <span className="period-bar__main-meta">
              {len}d {"\u00b7"} {totalTickets.toLocaleString("pt-BR")} tickets
            </span>
          )}
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {open && (
          <div className="period-bar__menu">
            <div className="period-bar__menu-section">
              <span className="period-bar__menu-title">Periodo</span>
              <div className="period-bar__preset-list">
                {periodPresets.map(p => (
                  <button
                    key={p.key}
                    type="button"
                    className="period-bar__preset"
                    onClick={() => applyPreset(p)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="period-bar__menu-divider" />

            <div className="period-bar__menu-section">
              <span className="period-bar__menu-title">Personalizado</span>
              <div className="period-bar__custom">
                <input
                  type="date"
                  className="dash-filter__input"
                  value={from}
                  onChange={e => setFrom(e.target.value)}
                />
                <span className="dash-filter__sep">ate</span>
                <input
                  type="date"
                  className="dash-filter__input"
                  value={to}
                  onChange={e => setTo(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ====== CHIP DE COMPARACAO ====== */}
      <div className="period-bar__compare-wrap" ref={compareRef}>
        {hasCompare ? (
          <button
            type="button"
            className="period-bar__compare-chip period-bar__compare-chip--active"
            onClick={() => setCompareOpen(o => !o)}
          >
            <span className="period-bar__compare-dot" />
            <span>
              vs {brDate(compareFrom)} {"\u2192"} {brDate(compareTo)}
            </span>
            <span
              className="period-bar__compare-x"
              onClick={(e) => { e.stopPropagation(); clearCompare(); }}
              title="Remover comparacao"
            >{"\u00d7"}</span>
          </button>
        ) : (
          <button
            type="button"
            className="period-bar__compare-chip"
            onClick={() => setCompareOpen(o => !o)}
            disabled={!from || !to}
            title={(!from || !to) ? "Selecione um periodo primeiro" : "Adicionar comparacao"}
          >
            + Comparar
          </button>
        )}

        {compareOpen && (
          <div className="period-bar__menu period-bar__menu--compare">
            <div className="period-bar__menu-section">
              <span className="period-bar__menu-title">Comparar com</span>
              <div className="period-bar__preset-list">
                {comparePresets.map(cp => (
                  <button
                    key={cp.key}
                    type="button"
                    className="period-bar__preset period-bar__preset--compare"
                    onClick={() => applyComparePreset(cp)}
                  >
                    <span>{cp.label}</span>
                    <span className="period-bar__preset-sub">
                      {brDate(cp.from)} {"\u2192"} {brDate(cp.to)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="period-bar__menu-divider" />

            <div className="period-bar__menu-section">
              <span className="period-bar__menu-title">Personalizado</span>
              <div className="period-bar__custom">
                <input
                  type="date"
                  className="dash-filter__input"
                  value={compareFrom}
                  onChange={e => setCompareFrom(e.target.value)}
                />
                <span className="dash-filter__sep">ate</span>
                <input
                  type="date"
                  className="dash-filter__input"
                  value={compareTo}
                  onChange={e => setCompareTo(e.target.value)}
                />
              </div>
              {hasCompare && (
                <button
                  type="button"
                  className="dash-filter__clear"
                  onClick={() => { clearCompare(); setCompareOpen(false); }}
                  style={{ marginTop: 8 }}
                >
                  Remover comparacao
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ====== ACOES ====== */}
      <div className="period-bar__actions">
        <button
          type="button"
          className="dash-filter__apply"
          onClick={onFilter}
          disabled={loading}
        >
          {loading ? "Carregando..." : "Filtrar"}
        </button>
        {(from || to || hasCompare) && (
          <button type="button" className="dash-filter__clear" onClick={clearAll}>
            Limpar
          </button>
        )}
      </div>
    </div>
  );
}
