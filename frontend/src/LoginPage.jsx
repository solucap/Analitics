import { useState, useEffect } from "react";
import "./login.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:3000";

const IconUser = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const IconLock = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const IconId = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="5" width="20" height="14" rx="2" />
    <line x1="2" y1="10" x2="22" y2="10" />
  </svg>
);

const IconArrow = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="5" y1="12" x2="19" y2="12" />
    <polyline points="12 5 19 12 12 19" />
  </svg>
);

const IconSpinner = () => (
  <svg className="lp-spinner" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
  </svg>
);

export default function LoginPage({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [setupMode, setSetupMode] = useState(false);
  const [name, setName] = useState("");
  const [setupDone, setSetupDone] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao fazer login");

      sessionStorage.setItem("token", data.token);
      sessionStorage.setItem("user", JSON.stringify(data.user));
      onLogin(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSetup = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim() || !name.trim()) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${API}/auth/setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password, name: name.trim() }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro no setup");

      setSetupDone(true);
      setSetupMode(false);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`lp ${visible ? "lp--visible" : ""}`}>
      {/* ══════════ LADO ESQUERDO — BRANDING ══════════ */}
      <div className="lp-hero">
        <div className="lp-hero__bg" />
        <div className="lp-hero__grid" />

        <div className="lp-hero__inner">
          {/* Logo */}
          <div className="lp-logo">
            <div className="lp-logo__icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 3v18h18" />
                <path d="M18 9l-5-6-4 8-3-2" />
              </svg>
            </div>
            <span className="lp-logo__text">Solucap Analytics</span>
          </div>

          {/* Headline */}
          <h1 className="lp-hero__title">
            Transforme seu suporte<br />em inteligencia
          </h1>

          <p className="lp-hero__sub">
            Monitore SLA, reduza tempo de resposta e tome decisoes
            com IA em tempo real.
          </p>

          {/* Metrics */}
          <div className="lp-metrics">
            <div className="lp-metric">
              <span className="lp-metric__val">93.9%</span>
              <span className="lp-metric__lbl">SLA</span>
            </div>
            <div className="lp-metric__sep" />
            <div className="lp-metric">
              <span className="lp-metric__val">39.7h</span>
              <span className="lp-metric__lbl">FRT</span>
            </div>
            <div className="lp-metric__sep" />
            <div className="lp-metric">
              <span className="lp-metric__val lp-metric__val--accent">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7z" />
                  <circle cx="12" cy="9" r="2.5" />
                </svg>
                Insights
              </span>
              <span className="lp-metric__lbl">IA Claude</span>
            </div>
          </div>
        </div>

        <p className="lp-hero__footer">
          Solucap Sistemas &mdash; Tecnologia para recapadoras
        </p>
      </div>

      {/* ══════════ LADO DIREITO — LOGIN ══════════ */}
      <div className="lp-right">
        <div className="lp-card">
          <div className="lp-card__head">
            <h2 className="lp-card__title">
              {setupMode ? "Criar administrador" : "Bem-vindo de volta"}
            </h2>
            <p className="lp-card__desc">
              {setupMode
                ? "Configure o primeiro usuario do sistema"
                : "Acesse seu painel de analytics"}
            </p>
          </div>

          {setupDone && (
            <div className="lp-toast lp-toast--ok">
              Admin criado com sucesso! Faca login abaixo.
            </div>
          )}

          {error && (
            <div className="lp-toast lp-toast--err">{error}</div>
          )}

          <form
            onSubmit={setupMode ? handleSetup : handleLogin}
            className="lp-form"
          >
            {setupMode && (
              <div className="lp-field">
                <label className="lp-label">Nome completo</label>
                <div className="lp-input-box">
                  <span className="lp-input-ico"><IconId /></span>
                  <input
                    className="lp-input"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Josimar Duarte"
                    autoFocus
                  />
                </div>
              </div>
            )}

            <div className="lp-field">
              <label className="lp-label">Usuario</label>
              <div className="lp-input-box">
                <span className="lp-input-ico"><IconUser /></span>
                <input
                  className="lp-input"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="seu.usuario"
                  autoFocus={!setupMode}
                  autoComplete="username"
                />
              </div>
            </div>

            <div className="lp-field">
              <label className="lp-label">Senha</label>
              <div className="lp-input-box">
                <span className="lp-input-ico"><IconLock /></span>
                <input
                  className="lp-input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Sua senha"
                  autoComplete="current-password"
                />
              </div>
            </div>

            <button type="submit" className="lp-btn" disabled={loading}>
              {loading ? (
                <><IconSpinner /><span>Entrando...</span></>
              ) : (
                <><span>{setupMode ? "Criar admin" : "Entrar"}</span><IconArrow /></>
              )}
            </button>
          </form>

          <div className="lp-card__foot">
            <button
              type="button"
              className="lp-link"
              onClick={() => { setSetupMode(!setupMode); setError(""); setSetupDone(false); }}
            >
              {setupMode ? "Voltar ao login" : "Primeiro acesso? Criar admin"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
