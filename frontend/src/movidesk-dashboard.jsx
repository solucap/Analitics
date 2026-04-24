import { useState, useCallback, useEffect } from "react";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
  BarChart, Bar, XAxis, YAxis,
  LineChart, Line, CartesianGrid, LabelList,
  ComposedChart
} from "recharts";
import KpiMain from "./components/KpiMain";
import KpiSecondary from "./components/KpiSecondary";
import InsightCard from "./components/InsightCard";
import DashFilter from "./components/DashFilter";
import PredictiveAlert from "./components/PredictiveAlert";
import ChartStory from "./components/ChartStory";

const API = import.meta.env.VITE_API_URL || "http://localhost:3000";

let _token = "";

export function setTokenForFetch(t) {
  _token = t;
}

function apiFetch(url, options = {}) {
  const headers = { ...options.headers };
  if (_token) headers["Authorization"] = `Bearer ${_token}`;
  return fetch(url, { ...options, headers });
}
const COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];

const pieLabel = ({ percent, cx, cy, midAngle, innerRadius, outerRadius }) => {
  if (percent < 0.03) return null;
  const RADIAN = Math.PI / 180;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.65;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={700} fill="#fff">
      {`${Math.round(percent * 100)}%`}
    </text>
  );
};

export default function MovideskDashboard({ token, user, onLogout }) {
  // Configurar token JWT para todas as requisições
  setTokenForFetch(token);
  const [visao, setVisao] = useState("consultoria");
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [compareFrom, setCompareFrom] = useState("");
  const [compareTo, setCompareTo] = useState("");
  const [compareData, setCompareData] = useState(null);
  const [periodoSync, setPeriodoSync] = useState("90");

  // KPI states
  const [summary, setSummary] = useState(null);
  const [statusData, setStatusData] = useState([]);
  const [channelData, setChannelData] = useState([]);
  const [channelPeriodData, setChannelPeriodData] = useState([]);
  const [urgencyPeriodData, setUrgencyPeriodData] = useState([]);
  const [categoryData, setCategoryData] = useState([]);
  const [agentData, setAgentData] = useState([]);
  const [teamData, setTeamData] = useState([]);
  const [dailyData, setDailyData] = useState([]);
  const [weeklyData, setWeeklyData] = useState([]);
  const [slaData, setSlaData] = useState([]);
  const [waitingData, setWaitingData] = useState([]);
  const [closedByAgent, setClosedByAgent] = useState([]);
  const [closedByAgentWeekly, setClosedByAgentWeekly] = useState([]);
  const [supportVsDev, setSupportVsDev] = useState([]);
  const [devOpen, setDevOpen] = useState([]);
  const [devSla, setDevSla] = useState([]);
  const [moreflexData, setMoreflexData] = useState(null);
  const [openByTeam, setOpenByTeam] = useState([]);
  const [openByTeamPeriod, setOpenByTeamPeriod] = useState([]);
  const [openByAgent, setOpenByAgent] = useState([]);
  const [metricas, setMetricas] = useState(null);
  const [metricasSemana, setMetricasSemana] = useState([]);

  // IA
  const [analysis, setAnalysis] = useState("");
  const [loadingAI, setLoadingAI] = useState(false);
  const [aiError, setAiError] = useState("");
  const [predictions, setPredictions] = useState([]);

  const fetchKpis = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      p.set("view", visao);
      if (from) p.set("from", from);
      if (to) p.set("to", to);
      const useCompare = visao === "consultoria" && compareFrom && compareTo && from && to;
      if (useCompare) {
        p.set("compareFrom", compareFrom);
        p.set("compareTo", compareTo);
      }

      const data = await apiFetch(`${API}/api/dashboard?${p}`).then(r => r.json());

      if (data.error) { console.error("Erro:", data.error); return; }

      setCompareData(data.compare || null);

      // Summary
      const s = data.summary || {};
      setSummary({
        total: Number(s.total || 0),
        abertos: Number(s.abertos || 0),
        concluidos: Number(s.encerrados || s.concluidos || 0),
        taxa_resolucao: s.taxa_resolucao || 0,
        media_dia_util: s.media_dia_util || 0,
      });

      // Status
      setStatusData((data.status || []).map(r => ({ ...r, value: Number(r.value) })));

      // Canais (usado nos dois paineis)
      setChannelData((data.canais || []).map(r => ({ ...r, value: Number(r.value) })));
      setChannelPeriodData((data.canais || []).map(r => ({ ...r, value: Number(r.value) })));

      // Urgencia
      setUrgencyPeriodData((data.urgencia || []).map(r => ({ ...r, value: Number(r.value) })));

      // Backlog semanal
      setWeeklyData((data.backlog || []).map(r => ({
        semana: r.semana_label || r.semana,
        criados: Number(r.criados),
        concluidos: Number(r.encerrados || r.concluidos),
        backlog_acumulado: r.backlog_acumulado != null ? Number(r.backlog_acumulado) : null,
        variacao: Number(r.variacao || 0),
      })));

      // SLA
      setSlaData((data.sla || []).map(r => ({ name: r.name, value: Number(r.value) })));

      // Aguardando
      setWaitingData((data.aguardando || []).map(r => ({ motivo: r.motivo, value: Number(r.value) })));

      // Daily
      setDailyData((data.daily || []).map(r => ({
        ...r,
        label: r.label || r.date,
        total: Number(r.total),
      })));

      // Agentes
      setAgentData((data.agentes || []).map(r => ({ ...r, total: Number(r.total), encerrados: Number(r.encerrados), abertos: Number(r.abertos), tempo_medio_dias: Number(r.tempo_medio_dias || 0) })));

      // Encerrados por agente (consultoria)
      if (data.encerradosPorAgente) {
        setClosedByAgent(data.encerradosPorAgente.map(r => ({
          ...r, fechado: Number(r.fechado), resolvido: Number(r.resolvido),
          total: Number(r.total)
        })));
      }
      if (data.encerradosPorAgenteSemanal) {
        setClosedByAgentWeekly(data.encerradosPorAgenteSemanal.map(r => ({
          ...r, total: Number(r.total)
        })));
      } else {
        setClosedByAgentWeekly([]);
      }

      // Metricas de atendimento (consultoria)
      if (data.metricas) {
        setMetricas(data.metricas);
      }
      setMetricasSemana((data.metricasPorSemana || []).map(r => ({
        ...r,
        total: Number(r.total), abertos: Number(r.abertos), encerrados: Number(r.encerrados),
        taxa_resolucao: Number(r.taxa_resolucao || 0), tma_dias: Number(r.tma_dias || 0),
        frt_horas: Number(r.frt_horas || 0), fcr_pct: Number(r.fcr_pct || 0),
        sla_pct: Number(r.sla_pct || 0), reaberturas: Number(r.reaberturas || 0),
        media_dia_util: Number(r.media_dia_util || 0),
      })));

      // Abertos por agente (consultoria)
      if (data.abertosPorAgente) {
        setOpenByAgent(data.abertosPorAgente.map(r => ({
          name: r.name, total: Number(r.total), atrasados: Number(r.atrasados),
          em_atendimento: Number(r.em_atendimento), aguardando: Number(r.aguardando),
          novos: Number(r.novos), retorno: Number(r.retorno || 0),
        })));
      }

      // Suporte vs Dev (consultoria)
      if (data.suporteVsDev) {
        setSupportVsDev(data.suporteVsDev.map(r => ({ categoria: r.categoria_agrupada || r.categoria, total: Number(r.total) })));
      }

      // Dev categoria + SLA (desenvolvimento)
      if (data.devCategoria) {
        setDevOpen(data.devCategoria.map(r => ({ categoria: r.categoria, total: Number(r.total) })));
      }
      if (data.devSla) {
        setDevSla(data.devSla.map(r => ({ name: r.name, value: Number(r.value) })));
      }
      if (data.moreflex) {
        setMoreflexData(data.moreflex);
      }

    } catch (err) {
      console.error("Erro fetchKpis:", err);
    } finally {
      setLoading(false);
    }
  }, [from, to, visao, compareFrom, compareTo]);

  const [lastSyncTime, setLastSyncTime] = useState(null);

  const fetchLastSync = async () => {
    try {
      const r = await apiFetch(`${API}/sync/status`).then(r => r.json());
      if (r.lastSync) setLastSyncTime(new Date(r.lastSync));
    } catch {}
  };

  const syncAndFetch = async () => {
    await syncData();
    await fetchLastSync();
    await fetchKpis();
  };

  const fetchPredictions = async () => {
    try {
      const r = await apiFetch(`${API}/predictive?view=${visao}`).then(r => r.json());
      if (r.predictions) setPredictions(r.predictions);
    } catch {}
  };

  // Auto-load ao montar e ao trocar visão
  useEffect(() => {
    fetchLastSync();
    fetchPredictions();
    fetchKpis();

    // Auto-refresh previsoes a cada 60s
    const interval = setInterval(fetchPredictions, 60000);
    return () => clearInterval(interval);
  }, [visao]);

  const analisarIA = async () => {
    setLoadingAI(true);
    setAnalysis("");
    setAiError("");
    try {
      const res = await apiFetch(`${API}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tickets: [
          { resumo: "Total", valor: summary.total },
          { resumo: "Abertos", valor: summary.abertos },
          { resumo: "Encerrados", valor: summary.concluidos },
          { resumo: "Taxa Resolução", valor: summary.taxa_resolucao + "%" },
          { resumo: "Tempo Médio (dias)", valor: summary.tempo_medio_dias },
          ...statusData.map(s => ({ status: s.name, quantidade: s.value })),
          ...urgencyPeriodData.map(u => ({ urgencia: u.name, quantidade: u.value })),
          ...teamData.map(t => ({ equipe: t.name, total: t.total, abertos: t.abertos, concluidos: t.concluidos })),
          ...categoryData.map(c => ({ categoria: c.name, quantidade: c.value })),
        ] })
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || "Erro na API");
      setAnalysis(data.analysis || "");
    } catch {
      setAiError("erro");
    } finally {
      setLoadingAI(false);
    }
  };

  const hasData = summary && Number(summary.total) > 0;
  const total = hasData ? Number(summary.total) : 0;
  const abertos = hasData ? Number(summary.abertos) : 0;
  const concluidos = hasData ? Number(summary.concluidos) : 0;
  const mediaDia = hasData && dailyData.length > 0 ? (total / dailyData.length).toFixed(1) : 0;

  // ===== COMPARACAO =====
  const hasCompare = !!compareData;
  const compareSummary = hasCompare ? {
    total: Number(compareData.summary?.total || 0),
    abertos: Number(compareData.summary?.abertos || 0),
    concluidos: Number(compareData.summary?.encerrados || compareData.summary?.concluidos || 0),
    taxa_resolucao: compareData.summary?.taxa_resolucao || 0,
    media_dia_util: compareData.summary?.media_dia_util || 0,
  } : null;
  const compareMetricas = hasCompare ? compareData.metricas : null;
  const compareStatusData = hasCompare ? (compareData.status || []).map(r => ({ ...r, value: Number(r.value) })) : [];
  const compareChannelData = hasCompare ? (compareData.canais || []).map(r => ({ ...r, value: Number(r.value) })) : [];
  const compareUrgencyData = hasCompare ? (compareData.urgencia || []).map(r => ({ ...r, value: Number(r.value) })) : [];
  const compareSlaData = hasCompare ? (compareData.sla || []).map(r => ({ ...r, value: Number(r.value) })) : [];
  const compareDaily = hasCompare ? (compareData.daily || []).map(r => ({ ...r, label: r.label || r.date, total: Number(r.total) })) : [];
  const compareWeekly = hasCompare ? (compareData.backlog || []).map(r => ({
    semana: r.semana_label || r.semana,
    criados: Number(r.criados),
    concluidos: Number(r.encerrados || r.concluidos),
    backlog_acumulado: r.backlog_acumulado != null ? Number(r.backlog_acumulado) : null,
  })) : [];
  const compareClosedByAgent = hasCompare && compareData.encerradosPorAgente
    ? compareData.encerradosPorAgente.map(r => ({ ...r, total: Number(r.total) }))
    : [];
  const compareSupportVsDev = hasCompare && compareData.suporteVsDev
    ? compareData.suporteVsDev.map(r => ({ categoria: r.categoria_agrupada || r.categoria, total: Number(r.total) }))
    : [];
  const compareMediaDia = hasCompare && compareDaily.length > 0
    ? (Number(compareSummary.total) / compareDaily.length).toFixed(1)
    : 0;

  // Merge serie categorica por name (status/canais/urgencia/sla)
  const mergeByKey = (curr, prev, key = "name") => {
    const map = new Map();
    curr.forEach(r => map.set(r[key], { [key]: r[key], atual: Number(r.value || r.total || 0), anterior: 0 }));
    prev.forEach(r => {
      const k = r[key];
      const v = Number(r.value || r.total || 0);
      if (map.has(k)) map.get(k).anterior = v;
      else map.set(k, { [key]: k, atual: 0, anterior: v });
    });
    return Array.from(map.values());
  };
  // Alinha serie temporal por indice (ranges podem ter tamanhos diferentes)
  const alignByIndex = (curr, prev, labelKey) => {
    const n = Math.min(curr.length, prev.length);
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push({
        idx: i,
        label: curr[i]?.[labelKey] || `${i + 1}`,
        labelComp: prev[i]?.[labelKey] || null,
        atual: curr[i]?.total ?? curr[i]?.criados ?? null,
        anterior: prev[i]?.total ?? prev[i]?.criados ?? null,
      });
    }
    return out;
  };

  // Variação semanal
  const weeklyVariation = weeklyData.length >= 2
    ? weeklyData.slice(1).map((curr, i) => {
        const prev = weeklyData[i];
        const vc = prev.criados === 0 ? (curr.criados > 0 ? 100 : 0) : Math.round(((curr.criados - prev.criados) / prev.criados) * 100);
        const vco = prev.concluidos === 0 ? (curr.concluidos > 0 ? 100 : 0) : Math.round(((curr.concluidos - prev.concluidos) / prev.concluidos) * 100);
        return { semana: `${prev.semana} → ${curr.semana}`, varCriados: vc, varConcluidos: vco };
      })
    : [];

  // Backlog acumulado (usa dados do backend que calcula desde o inicio)
  const backlogData = weeklyData.map(w => ({
    semana: w.semana,
    backlog: w.backlog_acumulado != null ? Number(w.backlog_acumulado) : (w.criados - w.concluidos),
    variacao: w.criados - w.concluidos,
  }));

  return (
    <div style={styles.page}>
      {/* HEADER */}
      <header style={styles.header}>
        <div>
          <h1 style={styles.logo}>Solucap Analytics</h1>
          <p style={{ fontSize: 13, color: "var(--text)", margin: "2px 0 0" }}>
            {user ? `Ola, ${user.name.split(" ")[0]}` : "Painel de atendimento"}
            {lastSyncTime && <span style={{ marginLeft: 8, opacity: .6 }}>Sync: {lastSyncTime.toLocaleString("pt-BR")}</span>}
          </p>
        </div>
        <div style={styles.headerActions}>
          <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", border: "1px solid var(--border)" }}>
            <button onClick={() => setVisao("consultoria")} style={{ padding: "8px 20px", fontSize: 13, fontWeight: 600, border: "none", cursor: "pointer", background: visao === "consultoria" ? "var(--accent)" : "transparent", color: visao === "consultoria" ? "#fff" : "var(--text)" }}>Consultoria</button>
            <button onClick={() => setVisao("desenvolvimento")} style={{ padding: "8px 20px", fontSize: 13, fontWeight: 600, border: "none", borderLeft: "1px solid var(--border)", cursor: "pointer", background: visao === "desenvolvimento" ? "var(--accent)" : "transparent", color: visao === "desenvolvimento" ? "#fff" : "var(--text)" }}>Desenvolvimento</button>
          </div>
          <button onClick={fetchKpis} disabled={loading} style={styles.btnPrimary}>
            {loading ? "Carregando..." : "Recarregar"}
          </button>
          <button onClick={onLogout} style={styles.btnOutline}>Sair</button>
        </div>
      </header>

      {/* FILTROS */}
      {hasData && (
        <DashFilter
          from={from} to={to}
          setFrom={setFrom} setTo={setTo}
          compareFrom={compareFrom} compareTo={compareTo}
          setCompareFrom={setCompareFrom} setCompareTo={setCompareTo}
          onFilter={fetchKpis}
          onClear={() => { setFrom(""); setTo(""); setCompareFrom(""); setCompareTo(""); }}
          totalTickets={Number(summary?.total || 0)}
          loading={loading}
        />
      )}

      {/* CONTEÚDO PRINCIPAL */}
      {!hasData ? (
        <div style={styles.empty}>
          <p style={styles.emptyText}>
            {syncing || loading ? "Sincronizando dados..." : 'Clique em "Recarregar" para buscar dados'}
          </p>
        </div>
      ) : (
        <>
          {/* ===== VISÃO CONSULTORIA ===== */}
          {visao === "consultoria" && <>

          {/* KPI PRINCIPAL */}
          <KpiMain
            summary={summary} metricas={metricas} metricasSemana={metricasSemana} loading={loading}
            compareSummary={hasCompare ? compareSummary : null}
            compareMetricas={hasCompare ? compareMetricas : null}
          />

          {/* KPI SECUNDÁRIO */}
          <KpiSecondary
            metricas={metricas} mediaDia={mediaDia}
            compareMetricas={hasCompare ? compareMetricas : null}
            compareMediaDia={hasCompare ? compareMediaDia : null}
          />

          {/* BANNER COMPARACAO */}
          {hasCompare && compareData?.summary && (
            <div style={{
              marginTop: 8, marginBottom: 16,
              padding: "10px 14px",
              borderRadius: 8,
              background: "var(--accent-bg)",
              border: "1px solid var(--accent)",
              fontSize: 13,
              color: "var(--text-h)",
            }}>
              <strong>Comparando:</strong> {from} a {to}
              {" "}<span style={{ opacity: .6 }}>vs.</span>{" "}
              {compareFrom} a {compareTo}
              <span style={{ marginLeft: 12, opacity: .7 }}>
                ({compareSummary.total} tickets no periodo comparado)
              </span>
            </div>
          )}

          {/* ===== COMPARACAO DE PERIODOS ===== */}
          {hasCompare && (
            <div style={{ marginTop: 8, marginBottom: 24 }}>
              <h2 style={{ ...styles.cardTitle, marginBottom: 16 }}>Comparacao de periodos</h2>

              <div className="content-grid" style={styles.contentGrid}>
                <div style={styles.card}>
                  <h3 style={{ ...styles.cardTitle, fontSize: 15 }}>Status — atual vs comparado</h3>
                  <CompareBars data={mergeByKey(statusData, compareStatusData, "name")} labelKey="name" />
                </div>
                <div style={styles.card}>
                  <h3 style={{ ...styles.cardTitle, fontSize: 15 }}>Canais — atual vs comparado</h3>
                  <CompareBars data={mergeByKey(channelData, compareChannelData, "name")} labelKey="name" />
                </div>
              </div>

              <div className="content-grid" style={{ ...styles.contentGrid, marginTop: 16 }}>
                <div style={styles.card}>
                  <h3 style={{ ...styles.cardTitle, fontSize: 15 }}>Urgencia — atual vs comparado</h3>
                  <CompareBars data={mergeByKey(urgencyPeriodData, compareUrgencyData, "name")} labelKey="name" />
                </div>
                <div style={styles.card}>
                  <h3 style={{ ...styles.cardTitle, fontSize: 15 }}>SLA — atual vs comparado</h3>
                  <CompareBars data={mergeByKey(slaData, compareSlaData, "name")} labelKey="name" />
                </div>
              </div>

              {(dailyData.length > 0 || compareDaily.length > 0) && (
                <div style={{ ...styles.card, marginTop: 16 }}>
                  <h3 style={{ ...styles.cardTitle, fontSize: 15 }}>Volume diario — alinhado por dia do periodo</h3>
                  <CompareSeries data={alignByIndex(dailyData, compareDaily, "label")} />
                </div>
              )}

              {(weeklyData.length > 0 || compareWeekly.length > 0) && (() => {
                const criadosAtual = weeklyData.reduce((s, w) => s + (w.criados || 0), 0);
                const criadosComp = compareWeekly.reduce((s, w) => s + (w.criados || 0), 0);
                const encAtual = weeklyData.reduce((s, w) => s + (w.concluidos || 0), 0);
                const encComp = compareWeekly.reduce((s, w) => s + (w.concluidos || 0), 0);
                const data = [
                  { name: "Criados", atual: criadosAtual, anterior: criadosComp },
                  { name: "Encerrados", atual: encAtual, anterior: encComp },
                ];
                return (
                  <div style={{ ...styles.card, marginTop: 16 }}>
                    <h3 style={{ ...styles.cardTitle, fontSize: 15 }}>Volume total — atual vs comparado</h3>
                    <CompareBars data={data} labelKey="name" vertical />
                  </div>
                );
              })()}

              {(closedByAgent.length > 0 || compareClosedByAgent.length > 0) && (
                <div style={{ ...styles.card, marginTop: 16 }}>
                  <h3 style={{ ...styles.cardTitle, fontSize: 15 }}>Encerrados por agente — atual vs comparado</h3>
                  <CompareBars
                    data={mergeByKey(
                      closedByAgent.map(r => ({ name: r.name, value: r.total })),
                      compareClosedByAgent.map(r => ({ name: r.name, value: r.total })),
                      "name",
                    )}
                    labelKey="name"
                    vertical
                  />
                </div>
              )}

              {(supportVsDev.length > 0 || compareSupportVsDev.length > 0) && (
                <div style={{ ...styles.card, marginTop: 16 }}>
                  <h3 style={{ ...styles.cardTitle, fontSize: 15 }}>Fila desenvolvimento — atual vs comparado</h3>
                  <CompareBars
                    data={mergeByKey(
                      supportVsDev.map(r => ({ name: r.categoria, value: r.total })),
                      compareSupportVsDev.map(r => ({ name: r.categoria, value: r.total })),
                      "name",
                    )}
                    labelKey="name"
                    vertical
                  />
                </div>
              )}
            </div>
          )}

          {/* ALERTAS + INSIGHTS lado a lado (ambos colapsaveis) */}
          <div className="content-grid" style={{ ...styles.contentGrid, marginBottom: 24 }}>
            <PredictiveAlert predictions={predictions} />
            <InsightCard
              analysis={analysis}
              loading={loadingAI}
              onAnalyze={analisarIA}
              hasData={hasData}
              error={aiError}
              totalTickets={total}
            />
          </div>

          {/* EVOLUÇÃO SEMANAL DE MÉTRICAS */}
          {metricasSemana.length > 1 && (() => {
            const pct = (val, prevVal) => {
              if (!prevVal || prevVal === 0) return null;
              return Math.round(((val - prevVal) / prevVal) * 100);
            };
            const badge = (val, prevVal, inverse) => {
              const p = pct(val, prevVal);
              if (p === null || p === 0) return null;
              const better = inverse ? p < 0 : p > 0;
              const color = better ? "#22c55e" : "#ef4444";
              const arrow = p > 0 ? "▲" : "▼";
              return <span style={{ fontSize: 9, color, marginLeft: 2 }}>{arrow}{Math.abs(p)}%</span>;
            };
            const th = { textAlign: "center", padding: "8px 4px", color: "var(--text)", fontSize: 11, whiteSpace: "nowrap" };
            const td = { textAlign: "center", padding: "8px 4px", fontSize: 12 };
            const tdBold = { ...td, fontWeight: 700 };
            return (
            <div style={{ ...styles.card, marginTop: 16, overflowX: "auto" }}>
              <h2 style={{ ...styles.cardTitle, marginBottom: 16 }}>Evolução Semanal</h2>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid var(--border)" }}>
                    <th style={{ ...th, textAlign: "left", paddingLeft: 12 }}>Semana</th>
                    <th style={th}>Total</th>
                    <th style={th}>Abertos</th>
                    <th style={th}>Encerrados</th>
                    <th style={th}>Taxa Res.</th>
                    <th style={th}>Média/dia</th>
                    <th style={th}>FRT</th>
                    <th style={th}>FCR</th>
                    <th style={th}>SLA</th>
                    <th style={th}>Reaberturas</th>
                    <th style={th}>TMA</th>
                  </tr>
                </thead>
                <tbody>
                  {metricasSemana.map((s, i) => {
                    const prev = i > 0 ? metricasSemana[i - 1] : null;
                    return (
                      <tr key={i} style={{ borderBottom: "1px solid var(--border)" }}>
                        <td style={{ ...td, textAlign: "left", paddingLeft: 12, fontWeight: 600 }}>{s.label}</td>
                        <td style={tdBold}>{s.total} {badge(s.total, prev?.total)}</td>
                        <td style={td}>{s.abertos} {badge(s.abertos, prev?.abertos, true)}</td>
                        <td style={td}>{s.encerrados} {badge(s.encerrados, prev?.encerrados)}</td>
                        <td style={td}>{s.taxa_resolucao || "—"}% {badge(s.taxa_resolucao, prev?.taxa_resolucao)}</td>
                        <td style={td}>{s.media_dia_util || "—"}</td>
                        <td style={td}>{s.frt_horas ? `${s.frt_horas}h` : "—"} {badge(s.frt_horas, prev?.frt_horas, true)}</td>
                        <td style={td}>{s.fcr_pct ? `${s.fcr_pct}%` : "—"} {badge(s.fcr_pct, prev?.fcr_pct)}</td>
                        <td style={td}>{s.sla_pct ? `${s.sla_pct}%` : "—"} {badge(s.sla_pct, prev?.sla_pct)}</td>
                        <td style={td}>{s.reaberturas} {badge(s.reaberturas, prev?.reaberturas, true)}</td>
                        <td style={td}>{s.tma_dias ? `${s.tma_dias}d` : "—"} {badge(s.tma_dias, prev?.tma_dias, true)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            );
          })()}


          {/* EVOLUÇÃO SEMANAL - CRIADOS + CONCLUÍDOS */}
          {weeklyData.length > 0 && (() => {
            const lastW = weeklyData[weeklyData.length - 1];
            const prevW = weeklyData.length >= 2 ? weeklyData[weeklyData.length - 2] : null;
            const criadosVar = prevW ? Math.round(((lastW.criados - prevW.criados) / (prevW.criados || 1)) * 100) : 0;
            const encVar = prevW ? Math.round(((lastW.concluidos - prevW.concluidos) / (prevW.concluidos || 1)) * 100) : 0;
            const criadosSev = criadosVar > 15 ? "alta" : criadosVar > 0 ? "media" : "ok";
            const encSev = encVar > 0 ? "ok" : encVar < -15 ? "alta" : "media";
            return (
            <div className="content-grid" style={{ ...styles.contentGrid, marginTop: 24 }}>
              <ChartStory
                title="Volume semanal de chamados"
                insight={criadosVar !== 0 ? `${criadosVar > 0 ? "+" : ""}${criadosVar}% em relacao a semana anterior` : "Volume estavel"}
                action={criadosVar > 20 ? "Pico de demanda detectado — avaliar capacidade da equipe" : null}
                severity={criadosSev}
              >
                <div style={{ width: "100%", height: 300 }}>
                  <ResponsiveContainer>
                    <ComposedChart data={weeklyData.map((w, i) => {
                      const prev = i > 0 ? weeklyData[i - 1].criados : null;
                      const varPct = prev ? Math.round(((w.criados - prev) / prev) * 100) : null;
                      return { ...w, varCriados: varPct };
                    })} margin={{ top: 40, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="semana" fontSize={10} tick={{ fill: "var(--text)" }} />
                      <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                      <Tooltip contentStyle={tooltipStyle} labelFormatter={l => `Semana de ${l}`}
                        formatter={(v, name, props) => {
                          const vc = props.payload.varCriados;
                          const varStr = vc !== null ? ` (${vc > 0 ? "+" : ""}${vc}%)` : "";
                          return [`${v}${varStr}`, name];
                        }} />
                      <Bar name="Criados" dataKey="criados" radius={[4, 4, 0, 0]}>
                        {weeklyData.map((_, i) => <Cell key={i} fill={["#6366f1","#f59e0b","#22c55e","#ef4444","#8b5cf6","#ec4899","#6366f1","#f59e0b","#22c55e","#ef4444"][i % 10]} />)}
                        <LabelList content={({ x, y, width, value, index }) => {
                          const prev = index > 0 ? weeklyData[index - 1].criados : null;
                          const varPct = prev ? Math.round(((value - prev) / prev) * 100) : null;
                          const color = varPct > 0 ? "#ef4444" : varPct < 0 ? "#22c55e" : "var(--text)";
                          return (
                            <g>
                              <text x={x + width / 2} y={y - 22} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--text-h)">{value}</text>
                              {varPct !== null && <text x={x + width / 2} y={y - 10} textAnchor="middle" fontSize={8} fontWeight={600} fill={color}>{varPct > 0 ? "+" : ""}{varPct}%</text>}
                            </g>
                          );
                        }} />
                      </Bar>
                      <Line name="Tendência" type="monotone" legendType="none" dataKey="criados" stroke="#ef4444" strokeWidth={2} dot={{ r: 3, fill: "#ef4444" }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </ChartStory>
              <ChartStory
                title="Resolucao semanal"
                insight={encVar !== 0 ? `${encVar > 0 ? "+" : ""}${encVar}% na vazao de encerramento` : "Vazao de encerramento estavel"}
                action={encVar < -15 ? "Queda na resolucao — verificar gargalos na equipe" : null}
                severity={encSev}
              >
                <div style={{ width: "100%", height: 300 }}>
                  <ResponsiveContainer>
                    <ComposedChart data={weeklyData.map((w, i) => {
                      const prev = i > 0 ? weeklyData[i - 1].concluidos : null;
                      const varPct = prev ? Math.round(((w.concluidos - prev) / prev) * 100) : null;
                      return { ...w, varConcluidos: varPct };
                    })} margin={{ top: 40, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="semana" fontSize={10} tick={{ fill: "var(--text)" }} />
                      <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                      <Tooltip contentStyle={tooltipStyle} labelFormatter={l => `Semana de ${l}`}
                        formatter={(v, name, props) => {
                          const vc = props.payload.varConcluidos;
                          const varStr = vc !== null ? ` (${vc > 0 ? "+" : ""}${vc}%)` : "";
                          return [`${v}${varStr}`, name];
                        }} />
                      <Bar name="Encerrados" dataKey="concluidos" radius={[4, 4, 0, 0]}>
                        {weeklyData.map((_, i) => <Cell key={i} fill={["#22c55e","#3b82f6","#f59e0b","#ef4444","#8b5cf6","#ec4899","#22c55e","#3b82f6","#f59e0b","#ef4444"][i % 10]} />)}
                        <LabelList content={({ x, y, width, value, index }) => {
                          const prev = index > 0 ? weeklyData[index - 1].concluidos : null;
                          const varPct = prev ? Math.round(((value - prev) / prev) * 100) : null;
                          const color = varPct > 0 ? "#22c55e" : varPct < 0 ? "#ef4444" : "var(--text)";
                          return (
                            <g>
                              <text x={x + width / 2} y={y - 22} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--text-h)">{value}</text>
                              {varPct !== null && <text x={x + width / 2} y={y - 10} textAnchor="middle" fontSize={8} fontWeight={600} fill={color}>{varPct > 0 ? "+" : ""}{varPct}%</text>}
                            </g>
                          );
                        }} />
                      </Bar>
                      <Line name="Tendência" type="monotone" legendType="none" dataKey="concluidos" stroke="#ef4444" strokeWidth={2} dot={{ r: 3, fill: "#ef4444" }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </ChartStory>
            </div>
            );
          })()}


          {/* BACKLOG */}
          {backlogData.length > 0 && (() => {
            const lastBl = backlogData[backlogData.length - 1]?.backlog || 0;
            const prevBl = backlogData.length >= 2 ? backlogData[backlogData.length - 2]?.backlog || 0 : 0;
            const blGrowing = lastBl > prevBl;
            return (
            <div style={{ marginTop: 24 }}>
              <ChartStory
                title={`Backlog acumulado: ${lastBl} tickets`}
                insight={blGrowing ? "Fila em crescimento — entrada superando resolucao" : "Fila sob controle"}
                action={blGrowing ? "Redistribuir carga ou escalar equipe para reduzir fila" : null}
                severity={blGrowing ? "alta" : "info"}
              >
                <div style={{ width: "100%", height: 280 }}>
                  <ResponsiveContainer>
                    <LineChart data={backlogData} margin={{ top: 20, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="semana" fontSize={9} tick={{ fill: "var(--text)" }} />
                      <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                      <Tooltip contentStyle={tooltipStyle} formatter={v => [`${v} tickets`, "Backlog"]} />
                      <Line type="monotone" dataKey="backlog" stroke="#ef4444" strokeWidth={2} dot={{ r: 4, fill: "#ef4444" }}>
                        <LabelList dataKey="backlog" position="top" fontSize={10} fontWeight={600} fill="var(--text-h)" />
                      </Line>
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </ChartStory>
            </div>
            );
          })()}

          {/* URGÊNCIA + CANAIS (filtrados) */}
          {(() => {
            const urgAlta = urgencyPeriodData.find(u => u.name?.toLowerCase().includes("alta") || u.name?.toLowerCase().includes("critica"));
            const urgTotal = urgencyPeriodData.reduce((s, d) => s + d.value, 0);
            const urgPct = urgAlta && urgTotal > 0 ? Math.round((urgAlta.value / urgTotal) * 100) : 0;
            return (
          <div className="content-grid" style={{ ...styles.contentGrid, marginTop: 24 }}>
            <ChartStory
              title="Distribuicao por urgencia"
              insight={urgPct > 30 ? `${urgPct}% dos chamados sao de alta urgencia` : "Urgencia balanceada entre niveis"}
              action={urgPct > 40 ? "Criar fila prioritaria para alta urgencia" : null}
              severity={urgPct > 40 ? "alta" : urgPct > 25 ? "media" : "info"}
            >
              <PieChartCard data={urgencyPeriodData} />
            </ChartStory>
            <ChartStory
              title={`Canais de atendimento — ${channelData.reduce((s, d) => s + d.value, 0)} tickets`}
              insight={channelData.length > 0 ? `${channelData[0]?.name} e o canal mais utilizado` : null}
              severity="info"
            >
              <div style={{ width: "100%", height: 240 }}>
                <ResponsiveContainer>
                  <BarChart data={channelData} layout="vertical" margin={{ top: 5, right: 40, left: 10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis type="number" fontSize={11} tick={{ fill: "var(--text)" }} />
                    <YAxis dataKey="name" type="category" fontSize={10} tick={{ fill: "var(--text)" }} width={110} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="value" name="Tickets" fill="#6366f1" radius={[0, 4, 4, 0]}>
                      <LabelList dataKey="value" position="right" fontSize={10} fontWeight={600} fill="var(--text-h)" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartStory>
          </div>
          );
          })()}

          {/* TICKETS POR DIA */}
          {dailyData.length > 0 && (
            <div style={{ marginTop: 24 }}>
            <ChartStory
              title="Volume diario de chamados"
              insight={dailyData.length > 1 ? `Media de ${mediaDia} tickets/dia no periodo` : null}
              severity="info"
            >
              <div style={{ width: "100%", height: 300 }}>
                <ResponsiveContainer>
                  <ComposedChart data={dailyData} margin={{ top: 40, right: 20, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="label" fontSize={10} tick={{ fill: "var(--text)" }} />
                    <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="total" name="Tickets" radius={[4, 4, 0, 0]}>
                      {dailyData.map((_, i) => <Cell key={i} fill={["#6366f1","#f59e0b","#22c55e","#ef4444","#8b5cf6","#ec4899","#3b82f6","#6366f1","#f59e0b","#22c55e","#ef4444","#8b5cf6","#ec4899","#3b82f6"][i % 14]} />)}
                      <LabelList content={({ x, y, width, value, index }) => {
                        const prev = index > 0 ? dailyData[index - 1].total : null;
                        const varPct = prev ? Math.round(((value - prev) / prev) * 100) : null;
                        const color = varPct > 0 ? "#ef4444" : varPct < 0 ? "#22c55e" : "var(--text)";
                        return (
                          <g>
                            <text x={x + width / 2} y={y - 22} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--text-h)">{value}</text>
                            {varPct !== null && <text x={x + width / 2} y={y - 10} textAnchor="middle" fontSize={8} fontWeight={600} fill={color}>{varPct > 0 ? "+" : ""}{varPct}%</text>}
                          </g>
                        );
                      }} />
                    </Bar>
                    <Line type="monotone" dataKey="total" stroke="#ef4444" strokeWidth={2} dot={{ r: 3, fill: "#ef4444" }} legendType="none" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </ChartStory>
            </div>
          )}

          {/* ENCERRADOS POR AGENTE */}
          {closedByAgent.length > 0 && (() => {
            const totalEnc = closedByAgent.reduce((s, d) => s + d.total, 0);
            const topAgent = closedByAgent[0];
            const semanas = [...new Set(closedByAgentWeekly.map(r => r.semana))];
            const hasWeekly = closedByAgentWeekly.length > 0 && semanas.length > 1;
            const weeklyPivot = hasWeekly ? closedByAgent.map(a => {
              const row = { name: `${a.name} (${a.total})`, total: a.total };
              semanas.forEach(s => {
                const match = closedByAgentWeekly.find(r => r.name === a.name && r.semana === s);
                row[s] = match ? match.total : 0;
              });
              return row;
            }) : [];
            const palette = ["#6366f1", "#f59e0b", "#22c55e", "#ef4444", "#8b5cf6", "#ec4899", "#3b82f6"];
            return (
            <div style={{ marginTop: 24 }}>
            <ChartStory
              title={`Produtividade por agente — ${totalEnc} encerrados`}
              insight={topAgent ? `${topAgent.name} liderou com ${topAgent.total} tickets encerrados` : null}
              severity="info"
            >
              <div style={{ width: "100%", height: 320 }}>
                <ResponsiveContainer>
                  {hasWeekly ? (
                    <BarChart data={weeklyPivot} margin={{ top: 20, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="name" fontSize={10} tick={{ fill: "var(--text)" }} angle={-20} textAnchor="end" height={50} />
                      <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      {semanas.map((s, i) => (
                        <Bar key={s} name={s} dataKey={s} fill={palette[i % palette.length]} radius={[4, 4, 0, 0]}>
                          <LabelList dataKey={s} position="top" fontSize={10} fontWeight={600} fill="var(--text-h)" />
                        </Bar>
                      ))}
                    </BarChart>
                  ) : (
                    <BarChart data={closedByAgent} margin={{ top: 20, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="name" fontSize={10} tick={{ fill: "var(--text)" }} angle={-20} textAnchor="end" height={50} />
                      <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar name="Encerrados" dataKey="total" radius={[4, 4, 0, 0]}>
                        {closedByAgent.map((_, i) => <Cell key={i} fill={palette[i % palette.length]} />)}
                        <LabelList dataKey="total" position="top" fontSize={12} fontWeight={700} fill="var(--text-h)" />
                      </Bar>
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </ChartStory>
            </div>
            );
          })()}

          {/* TEMPO MÉDIO POR AGENTE (filtrado pelo periodo) */}
          {agentData.length > 0 && (() => {
            const agentDataLabeled = agentData.map(a => ({
              ...a,
              nameLabel: `${a.name} (${a.encerrados || 0})`,
              labelValor: `${a.tempo_medio_dias}d · ${Math.round(a.tempo_medio_dias * 24)}h`,
            }));
            return (
            <div style={{ marginTop: 24 }}>
              <ChartStory
                title="Tempo medio entre abertura e resolucao (dias)"
                insight={`Media geral: ${(agentData.reduce((s, d) => s + d.tempo_medio_dias, 0) / agentData.length).toFixed(1)} dias — numero entre parenteses = tickets encerrados no periodo`}
                severity="info"
              >
                <div style={{ width: "100%", height: 320 }}>
                  <ResponsiveContainer>
                    <BarChart data={agentDataLabeled} layout="vertical" margin={{ top: 5, right: 40, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis type="number" fontSize={11} tick={{ fill: "var(--text)" }} unit=" d" />
                      <YAxis dataKey="nameLabel" type="category" fontSize={10} tick={{ fill: "var(--text)" }} width={140} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} dias (${Math.round(v * 24)}h)`, "Tempo médio"]} />
                      <Bar name="Tempo médio (dias)" dataKey="tempo_medio_dias" radius={[0, 4, 4, 0]}>
                        {agentDataLabeled.map((_, i) => <Cell key={i} fill={["#6366f1","#f59e0b","#22c55e","#ef4444","#8b5cf6","#ec4899","#3b82f6"][i % 7]} />)}
                        <LabelList dataKey="labelValor" position="right" fontSize={11} fontWeight={600} fill="var(--text-h)" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartStory>
            </div>
            );
          })()}

          {/* ================================================================
              ESTADO ATUAL — paineis sem filtro de periodo (snapshot)
              ================================================================ */}
          <div style={{
            marginTop: 40, marginBottom: 16,
            padding: "16px 20px",
            borderTop: "3px solid var(--accent)",
            borderRadius: "12px 12px 0 0",
            background: "linear-gradient(180deg, var(--accent-bg) 0%, transparent 100%)",
          }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "var(--accent)", letterSpacing: "-0.3px" }}>
              Estado atual
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text)", opacity: .75 }}>
              Snapshot ao vivo — nao filtrado pelo periodo selecionado
            </p>
          </div>

          {/* SLA + MOTIVOS DE ESPERA */}
          {(() => {
            const slaVencido = slaData.find(d => d.name?.toLowerCase().includes("vencid"));
            const slaTotal = slaData.reduce((s, d) => s + d.value, 0);
            const waitingTotal = waitingData.reduce((s, d) => s + d.value, 0);
            return (
          <div className="content-grid" style={styles.contentGrid}>
            <ChartStory
              title={`Vencimento SLA — ${slaTotal} tickets`}
              insight={slaVencido ? `${slaVencido.value} tickets vencidos (${slaTotal > 0 ? Math.round((slaVencido.value / slaTotal) * 100) : 0}%)` : "Nenhum ticket vencido"}
              action={slaVencido && slaVencido.value > 5 ? "Priorizar tickets vencidos para evitar escalonamento" : null}
              severity={slaVencido && slaVencido.value > 10 ? "alta" : slaVencido && slaVencido.value > 0 ? "media" : "ok"}
            >
              <div style={{ width: "100%", height: 240 }}>
                <ResponsiveContainer>
                  <ComposedChart data={slaData} margin={{ top: 30, right: 20, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="name" fontSize={9} tick={{ fill: "var(--text)" }} />
                    <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                    <Tooltip contentStyle={tooltipStyle} content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const v = payload[0]?.value;
                      const total = slaData.reduce((s, d) => s + d.value, 0);
                      const pct = total > 0 ? Math.round((v / total) * 100) : 0;
                      return <div style={{ ...tooltipStyle, padding: 8 }}><strong>{label}</strong><br/>{v} tickets ({pct}%)</div>;
                    }} />
                    <Bar dataKey="value" name="Tickets" radius={[4, 4, 0, 0]}>
                      {slaData.map((d, i) => {
                        const colorMap = { "Vencido": "#ef4444", "Vencidos": "#ef4444", "Vence na semana": "#f59e0b", "Vence em 15 dias": "#3b82f6", "Vence em 30+ dias": "#22c55e", "Sem vencimento": "#8b5cf6" };
                        return <Cell key={i} fill={colorMap[d.name] || COLORS[i]} />;
                      })}
                      <LabelList content={({ x, y, width, value }) => {
                        const total = slaData.reduce((s, d) => s + d.value, 0);
                        const pct = total > 0 ? Math.round((value / total) * 100) : 0;
                        return (
                          <g>
                            <text x={x + width / 2} y={y - 18} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--text-h)">{value}</text>
                            <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={9} fill="var(--text)">{pct}%</text>
                          </g>
                        );
                      }} />
                    </Bar>
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </ChartStory>
            <ChartStory
              title={`Motivos de espera — ${waitingTotal} tickets`}
              insight={waitingData.length > 0 ? `Principal motivo: ${waitingData[0]?.motivo}` : null}
              action={waitingTotal > 20 ? "Revisar processos dos principais motivos de espera" : null}
              severity={waitingTotal > 30 ? "media" : "info"}
            >
              <div style={{ width: "100%", height: Math.max(280, waitingData.length * 36) }}>
                <ResponsiveContainer>
                  <BarChart data={waitingData} layout="vertical" margin={{ top: 5, right: 40, left: 10, bottom: 5 }} barSize={18}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis type="number" fontSize={11} tick={{ fill: "var(--text)" }} />
                    <YAxis dataKey="motivo" type="category" fontSize={10} tick={{ fill: "var(--text-h)" }} width={140} interval={0} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="value" name="Tickets" fill="#f59e0b" radius={[0, 4, 4, 0]}>
                      <LabelList dataKey="value" position="right" fontSize={10} fontWeight={600} fill="var(--text-h)" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartStory>
          </div>
          );
          })()}

          {/* CARGA POR AGENTE (estado atual) */}
          {openByAgent.length > 0 && (() => {
            const totalOpenAg = openByAgent.reduce((s, d) => s + d.total, 0);
            const totalAtrasados = openByAgent.reduce((s, d) => s + d.atrasados, 0);
            return (
            <div style={{ marginTop: 24 }}>
              <ChartStory
                title={`Carga por agente — ${totalOpenAg} em aberto`}
                insight={totalAtrasados > 0 ? `${totalAtrasados} tickets atrasados (SLA vencido)` : "Nenhum ticket atrasado"}
                action={totalAtrasados > 5 ? "Redistribuir tickets atrasados entre agentes disponiveis" : null}
                severity={totalAtrasados > 10 ? "alta" : totalAtrasados > 0 ? "media" : "info"}
              >
                <div style={{ width: "100%", height: 320 }}>
                  <ResponsiveContainer>
                    <ComposedChart data={openByAgent} margin={{ top: 20, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="name" fontSize={10} tick={{ fill: "var(--text)" }} angle={-20} textAnchor="end" height={50} interval={0} />
                      <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                      <Tooltip contentStyle={tooltipStyle} content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0]?.payload;
                        return <div style={{ ...tooltipStyle, padding: 8 }}>
                          <strong>{d.name}</strong><br/>
                          Aguardando: {d.aguardando}<br/>
                          Em atendimento: {d.em_atendimento}<br/>
                          Novos: {d.novos}<br/>
                          Retorno: {d.retorno || 0}<br/>
                          <span style={{ color: "#ef4444" }}>Atrasados (SLA): {d.atrasados}</span><br/>
                          <strong>Total: {d.total}</strong>
                        </div>;
                      }} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar name="Aguardando" dataKey="aguardando" stackId="a" fill="#f59e0b" />
                      <Bar name="Em atendimento" dataKey="em_atendimento" stackId="a" fill="#3b82f6" />
                      <Bar name="Novos" dataKey="novos" stackId="a" fill="#22c55e" />
                      <Bar name="Retorno" dataKey="retorno" stackId="a" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                      <Line dataKey="total" stroke="transparent" dot={false} legendType="none" isAnimationActive={false}>
                        <LabelList content={({ x, y, index }) => {
                          const d = openByAgent[index];
                          if (!d) return null;
                          return <g>
                            <text x={x} y={y - 6} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--text-h)">{d.total}</text>
                            {d.atrasados > 0 && <text x={x} y={y - 18} textAnchor="middle" fontSize={9} fill="#ef4444">({d.atrasados} atr.)</text>}
                          </g>;
                        }} />
                      </Line>
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </ChartStory>
            </div>
            );
          })()}

          {/* FILA DE DESENVOLVIMENTO */}
          {supportVsDev.length > 0 && (() => {
            const totalDev = supportVsDev.reduce((s, d) => s + d.total, 0);
            return (
            <div style={{ marginTop: 24 }}>
            <ChartStory
              title={`Fila de desenvolvimento — ${totalDev} tickets`}
              insight="Tickets da consultoria aguardando retorno do desenvolvimento"
              action={totalDev > 20 ? "Alinhar prioridades com equipe de desenvolvimento" : null}
              severity={totalDev > 30 ? "alta" : totalDev > 10 ? "media" : "info"}
            >
              <div style={{ width: "100%", height: 300 }}>
                <ResponsiveContainer>
                  <BarChart data={supportVsDev} margin={{ top: 20, right: 20, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="categoria" fontSize={10} tick={{ fill: "var(--text)" }} />
                    <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar name="Tickets" dataKey="total" radius={[4, 4, 0, 0]}>
                      {supportVsDev.map((_, i) => <Cell key={i} fill={["#ef4444","#f59e0b","#6366f1","#22c55e"][i] || COLORS[i]} />)}
                      <LabelList dataKey="total" position="top" fontSize={12} fontWeight={700} fill="var(--text-h)" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartStory>
            </div>
            );
          })()}
          </>}

          {/* ===== VISÃO DESENVOLVIMENTO ===== */}
          {visao === "desenvolvimento" && <>

          {/* STAT CARDS DEV */}
          <div className="stats-grid" style={styles.statsGrid}>
            <StatCard color="#6366f1" icon="📋" value={total} label="Total de Chamados" />
            <StatCard color="#22c55e" icon="🟢" value={abertos} label="Em Aberto" />
            <StatCard color="#ef4444" icon="🔴" value={concluidos} label="Encerrados" />
            <StatCard color="#f59e0b" icon="✅" value={`${summary?.taxa_resolucao || 0}%`} label="Taxa de Resolução" />
            <StatCard color="#8b5cf6" icon="📈" value={mediaDia} label="Média/dia" />
          </div>

          {/* EVOLUÇÃO SEMANAL DEV */}
          {weeklyData.length > 0 && (
            <div className="content-grid" style={{ ...styles.contentGrid, marginTop: 24 }}>
              <div style={styles.card}>
                <h2 style={styles.cardTitle}>Evolução Semanal — Criados</h2>
                <div style={{ width: "100%", height: 300 }}>
                  <ResponsiveContainer>
                    <ComposedChart data={weeklyData.map((w, i) => {
                      const prev = i > 0 ? weeklyData[i - 1].criados : null;
                      const varPct = prev ? Math.round(((w.criados - prev) / prev) * 100) : null;
                      return { ...w, varCriados: varPct };
                    })} margin={{ top: 40, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="semana" fontSize={9} tick={{ fill: "var(--text)" }} />
                      <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                      <Tooltip contentStyle={tooltipStyle} labelFormatter={l => `Semana de ${l}`} />
                      <Bar name="Criados" dataKey="criados" radius={[4, 4, 0, 0]}>
                        {weeklyData.map((_, i) => <Cell key={i} fill={["#6366f1","#f59e0b","#22c55e","#ef4444","#8b5cf6","#ec4899","#6366f1","#f59e0b","#22c55e","#ef4444"][i % 10]} />)}
                        <LabelList content={({ x, y, width, value, index }) => {
                          const prev = index > 0 ? weeklyData[index - 1].criados : null;
                          const varPct = prev ? Math.round(((value - prev) / prev) * 100) : null;
                          const color = varPct > 0 ? "#ef4444" : varPct < 0 ? "#22c55e" : "var(--text)";
                          return (<g><text x={x + width / 2} y={y - 22} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--text-h)">{value}</text>{varPct !== null && <text x={x + width / 2} y={y - 10} textAnchor="middle" fontSize={8} fontWeight={600} fill={color}>{varPct > 0 ? "+" : ""}{varPct}%</text>}</g>);
                        }} />
                      </Bar>
                      <Line name="Tendência" type="monotone" dataKey="criados" stroke="#ef4444" strokeWidth={2} dot={{ r: 3, fill: "#ef4444" }} legendType="none" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div style={styles.card}>
                <h2 style={styles.cardTitle}>Evolução Semanal — Encerrados</h2>
                <div style={{ width: "100%", height: 300 }}>
                  <ResponsiveContainer>
                    <ComposedChart data={weeklyData.map((w, i) => {
                      const prev = i > 0 ? weeklyData[i - 1].concluidos : null;
                      const varPct = prev ? Math.round(((w.concluidos - prev) / prev) * 100) : null;
                      return { ...w, varEncerrados: varPct };
                    })} margin={{ top: 40, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="semana" fontSize={9} tick={{ fill: "var(--text)" }} />
                      <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                      <Tooltip contentStyle={tooltipStyle} labelFormatter={l => `Semana de ${l}`} />
                      <Bar name="Encerrados" dataKey="concluidos" radius={[4, 4, 0, 0]}>
                        {weeklyData.map((_, i) => <Cell key={i} fill={["#22c55e","#3b82f6","#f59e0b","#ef4444","#8b5cf6","#ec4899","#22c55e","#3b82f6","#f59e0b","#ef4444"][i % 10]} />)}
                        <LabelList content={({ x, y, width, value, index }) => {
                          const prev = index > 0 ? weeklyData[index - 1].concluidos : null;
                          const varPct = prev ? Math.round(((value - prev) / prev) * 100) : null;
                          const color = varPct > 0 ? "#22c55e" : varPct < 0 ? "#ef4444" : "var(--text)";
                          return (<g><text x={x + width / 2} y={y - 22} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--text-h)">{value}</text>{varPct !== null && <text x={x + width / 2} y={y - 10} textAnchor="middle" fontSize={8} fontWeight={600} fill={color}>{varPct > 0 ? "+" : ""}{varPct}%</text>}</g>);
                        }} />
                      </Bar>
                      <Line name="Tendência" type="monotone" dataKey="concluidos" stroke="#ef4444" strokeWidth={2} dot={{ r: 3, fill: "#ef4444" }} legendType="none" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* BACKLOG DEV */}
          {backlogData.length > 0 && (
            <div style={{ ...styles.card, marginTop: 24 }}>
              <h2 style={styles.cardTitle}>Backlog Acumulado</h2>
              <div style={{ width: "100%", height: 280 }}>
                <ResponsiveContainer>
                  <LineChart data={backlogData} margin={{ top: 20, right: 20, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="semana" fontSize={9} tick={{ fill: "var(--text)" }} />
                    <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                    <Tooltip contentStyle={tooltipStyle} formatter={v => [`${v} tickets`, "Backlog"]} />
                    <Line type="monotone" dataKey="backlog" stroke="#ef4444" strokeWidth={2} dot={{ r: 4, fill: "#ef4444" }}>
                      <LabelList dataKey="backlog" position="top" fontSize={10} fontWeight={600} fill="var(--text-h)" />
                    </Line>
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* ================================================================
              ESTADO ATUAL — paineis sem filtro de periodo (snapshot)
              ================================================================ */}
          {(devOpen.length > 0 || devSla.length > 0) && (
            <div style={{
              marginTop: 40, marginBottom: 16,
              padding: "16px 20px",
              borderTop: "3px solid var(--accent)",
              borderRadius: "12px 12px 0 0",
              background: "linear-gradient(180deg, var(--accent-bg) 0%, transparent 100%)",
            }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "var(--accent)", letterSpacing: "-0.3px" }}>
                Estado atual
              </h2>
              <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text)", opacity: .75 }}>
                Snapshot ao vivo — nao filtrado pelo periodo selecionado
              </p>
            </div>
          )}

          {/* POR CATEGORIA + POR VENCIMENTO */}
          {devOpen.length > 0 && (
            <div className="content-grid" style={{ ...styles.contentGrid, marginTop: 0 }}>
              <div style={styles.card}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
                  <h2 style={{ ...styles.cardTitle, margin: 0 }}>Em Aberto — por Categoria</h2>
                  <span style={{ fontSize: 14, fontWeight: 700, color: "var(--accent)" }}>Total: {devOpen.reduce((s, d) => s + d.total, 0)}</span>
                </div>
                <div style={{ width: "100%", height: 280 }}>
                  <ResponsiveContainer>
                    <BarChart data={devOpen} margin={{ top: 20, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="categoria" fontSize={10} tick={{ fill: "var(--text)" }} />
                      <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar name="Total" dataKey="total" radius={[4, 4, 0, 0]}>
                        {devOpen.map((_, i) => <Cell key={i} fill={["#ef4444", "#f59e0b", "#6366f1", "#22c55e"][i] || COLORS[i]} />)}
                        <LabelList dataKey="total" position="top" fontSize={12} fontWeight={700} fill="var(--text-h)" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div style={styles.card}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
                  <h2 style={{ ...styles.cardTitle, margin: 0 }}>Em Aberto — por Vencimento</h2>
                  <span style={{ fontSize: 14, fontWeight: 700, color: "var(--accent)" }}>Total: {devSla.reduce((s, d) => s + d.value, 0)}</span>
                </div>
                <div style={{ width: "100%", height: 280 }}>
                  <ResponsiveContainer>
                    <ComposedChart data={devSla} margin={{ top: 30, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="name" fontSize={9} tick={{ fill: "var(--text)" }} />
                      <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                      <Tooltip contentStyle={tooltipStyle} content={({ active, payload, label }) => {
                        if (!active || !payload?.length) return null;
                        const v = payload[0]?.value;
                        const total = devSla.reduce((s, d) => s + d.value, 0);
                        const pct = total > 0 ? Math.round((v / total) * 100) : 0;
                        return <div style={{ ...tooltipStyle, padding: 8 }}><strong>{label}</strong><br/>{v} tickets ({pct}%)</div>;
                      }} />
                      <Bar dataKey="value" name="Tickets" radius={[4, 4, 0, 0]}>
                        {devSla.map((d, i) => {
                          const colorMap = { "Vencido": "#ef4444", "Vencidos": "#ef4444", "Vence na semana": "#f59e0b", "Vence em 15 dias": "#3b82f6", "Vence em 30+ dias": "#22c55e", "Sem vencimento": "#8b5cf6" };
                          return <Cell key={i} fill={colorMap[d.name] || COLORS[i]} />;
                        })}
                        <LabelList content={({ x, y, width, value }) => {
                          const total = devSla.reduce((s, d) => s + d.value, 0);
                          const pct = total > 0 ? Math.round((value / total) * 100) : 0;
                          return (<g><text x={x + width / 2} y={y - 18} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--text-h)">{value}</text><text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={9} fill="var(--text)">{pct}%</text></g>);
                        }} />
                      </Bar>
                      <Line type="monotone" dataKey="value" stroke="#ef4444" strokeWidth={2} dot={{ r: 3, fill: "#ef4444" }} legendType="none" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* PAINEL MOREFLEX */}
          {moreflexData && Number(moreflexData.summary?.total) > 0 && (() => {
            const ms = moreflexData.summary;
            const mCat = (moreflexData.categorias || []).map(r => ({ ...r, total: Number(r.total) }));
            const mStatus = (moreflexData.status || []).map(r => ({ ...r, value: Number(r.value) }));
            const mSla = (moreflexData.sla || []).map(r => ({ ...r, value: Number(r.value) }));
            const mUrg = (moreflexData.urgencia || []).map(r => ({ ...r, value: Number(r.value) }));
            const mAging = (moreflexData.aging || []).map(r => ({ ...r, value: Number(r.value) }));
            return <>
            <div style={{ marginTop: 32, padding: "16px 0 0", borderTop: "3px solid #8b5cf6" }}>
              <h2 style={{ fontSize: 20, fontWeight: 700, color: "#8b5cf6", margin: "0 0 4px" }}>Moreflex — estado atual</h2>
              <p style={{ fontSize: 12, color: "var(--text)", opacity: .75, margin: "0 0 16px" }}>
                Todos os tickets Moreflex ativos (nao filtrado pelo periodo)
              </p>

              {/* Stat cards Moreflex */}
              <div className="stats-grid" style={styles.statsGrid}>
                <StatCard color="#8b5cf6" icon="📋" value={ms.total} label="Total" tooltip="Total de tickets Moreflex no período" />
                <StatCard color="#22c55e" icon="🟢" value={ms.abertos} label="Em Aberto" tooltip="Tickets Moreflex ainda não encerrados" />
                <StatCard color="#ef4444" icon="🔴" value={ms.encerrados} label="Encerrados" tooltip="Tickets Moreflex finalizados" />
                <StatCard color="#f59e0b" icon="✅" value={`${ms.taxa_resolucao || 0}%`} label="Taxa Resolução" tooltip="Percentual de tickets encerrados" />
                <StatCard color="#ef4444" icon="⚠" value={ms.vencidos || 0} label="Vencidos (SLA)" tooltip="Tickets abertos com SLA vencido" />
              </div>

              {/* Gráficos Status + Categoria */}
              <div className="content-grid" style={{ ...styles.contentGrid, marginTop: 16 }}>
                <div style={styles.card}>
                  <h2 style={styles.cardTitle}>Status</h2>
                  <PieChartCard data={mStatus} />
                </div>
                <div style={styles.card}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                    <h2 style={{ ...styles.cardTitle, margin: 0 }}>Por Categoria</h2>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "var(--accent)" }}>Total: {mCat.reduce((s, d) => s + d.total, 0)}</span>
                  </div>
                  <div style={{ width: "100%", height: 240 }}>
                    <ResponsiveContainer>
                      <BarChart data={mCat} margin={{ top: 20, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                        <XAxis dataKey="name" fontSize={10} tick={{ fill: "var(--text)" }} />
                        <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar dataKey="total" name="Tickets" radius={[4, 4, 0, 0]}>
                          {mCat.map((_, i) => <Cell key={i} fill={["#ef4444","#f59e0b","#6366f1","#22c55e","#8b5cf6"][i]} />)}
                          <LabelList dataKey="total" position="top" fontSize={12} fontWeight={700} fill="var(--text-h)" />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Vencimento (SLA) */}
              {mSla.length > 0 && (
                <div style={{ ...styles.card, marginTop: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                    <h2 style={{ ...styles.cardTitle, margin: 0 }}>Distribuição por Vencimento (SLA)</h2>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "var(--accent)" }}>Total: {mSla.reduce((s, d) => s + d.value, 0)}</span>
                  </div>
                  <div style={{ width: "100%", height: 240 }}>
                    <ResponsiveContainer>
                      <BarChart data={mSla} margin={{ top: 30, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                        <XAxis dataKey="name" fontSize={9} tick={{ fill: "var(--text)" }} />
                        <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar dataKey="value" name="Tickets" radius={[4, 4, 0, 0]}>
                          {mSla.map((d, i) => {
                            const colorMap = { "Vencido": "#ef4444", "Vencidos": "#ef4444", "Vence na semana": "#f59e0b", "Vence em 15 dias": "#3b82f6", "Vence em 30+ dias": "#22c55e", "Sem vencimento": "#8b5cf6" };
                            return <Cell key={i} fill={colorMap[d.name] || COLORS[i]} />;
                          })}
                          <LabelList content={({ x, y, width, value }) => {
                            const total = mSla.reduce((s, d) => s + d.value, 0);
                            const pct = total > 0 ? Math.round((value / total) * 100) : 0;
                            return (
                              <g>
                                <text x={x + width / 2} y={y - 18} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--text-h)">{value}</text>
                                <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={9} fill="var(--text)">{pct}%</text>
                              </g>
                            );
                          }} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Urgencia + Aging */}
              {(mUrg.length > 0 || mAging.length > 0) && (
                <div className="content-grid" style={{ ...styles.contentGrid, marginTop: 16 }}>
                  {mUrg.length > 0 && (
                    <div style={styles.card}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                        <h2 style={{ ...styles.cardTitle, margin: 0 }}>Urgencia (em aberto)</h2>
                        <span style={{ fontSize: 14, fontWeight: 700, color: "var(--accent)" }}>Total: {mUrg.reduce((s, d) => s + d.value, 0)}</span>
                      </div>
                      <div style={{ width: "100%", height: 240 }}>
                        <ResponsiveContainer>
                          <BarChart data={mUrg} margin={{ top: 20, right: 20, left: 0, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                            <XAxis dataKey="name" fontSize={10} tick={{ fill: "var(--text)" }} />
                            <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                            <Tooltip contentStyle={tooltipStyle} />
                            <Bar dataKey="value" name="Tickets" radius={[4, 4, 0, 0]}>
                              {mUrg.map((d, i) => {
                                const urgColor = { "Critico": "#ef4444", "Alta": "#f59e0b", "Media": "#3b82f6", "Baixa": "#22c55e", "Sem urgencia": "#94a3b8" };
                                return <Cell key={i} fill={urgColor[d.name] || COLORS[i]} />;
                              })}
                              <LabelList dataKey="value" position="top" fontSize={12} fontWeight={700} fill="var(--text-h)" />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                  {mAging.length > 0 && (() => {
                    const agingTotal = mAging.reduce((s, d) => s + d.value, 0);
                    const antigos = mAging.filter(d => d.name === "31-60 dias" || d.name === "60+ dias").reduce((s, d) => s + d.value, 0);
                    const antigosPct = agingTotal > 0 ? Math.round((antigos / agingTotal) * 100) : 0;
                    return (
                      <div style={styles.card}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                          <h2 style={{ ...styles.cardTitle, margin: 0 }}>Tempo em aberto</h2>
                          <span style={{ fontSize: 13, fontWeight: 700, color: antigosPct > 40 ? "#ef4444" : "var(--accent)" }}>
                            {antigosPct}% {"> 30 dias"}
                          </span>
                        </div>
                        <div style={{ width: "100%", height: 240 }}>
                          <ResponsiveContainer>
                            <BarChart data={mAging} margin={{ top: 20, right: 20, left: 0, bottom: 5 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                              <XAxis dataKey="name" fontSize={10} tick={{ fill: "var(--text)" }} />
                              <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
                              <Tooltip contentStyle={tooltipStyle} />
                              <Bar dataKey="value" name="Tickets" radius={[4, 4, 0, 0]}>
                                {mAging.map((d, i) => {
                                  const agingColor = { "0-7 dias": "#22c55e", "8-30 dias": "#f59e0b", "31-60 dias": "#ef4444", "60+ dias": "#991b1b" };
                                  return <Cell key={i} fill={agingColor[d.name] || COLORS[i]} />;
                                })}
                                <LabelList content={({ x, y, width, value }) => {
                                  const pct = agingTotal > 0 ? Math.round((value / agingTotal) * 100) : 0;
                                  return (
                                    <g>
                                      <text x={x + width / 2} y={y - 18} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--text-h)">{value}</text>
                                      <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={9} fill="var(--text)">{pct}%</text>
                                    </g>
                                  );
                                }} />
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Tabela de tickets abertos */}
              {moreflexData.tickets?.length > 0 && (
                <div style={{ ...styles.card, marginTop: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <h2 style={{ ...styles.cardTitle, margin: 0 }}>Tickets em Aberto</h2>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "var(--accent)" }}>Total: {moreflexData.tickets.length}</span>
                  </div>
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                      <thead>
                        <tr style={{ borderBottom: "2px solid var(--border)" }}>
                          <th style={{ textAlign: "left", padding: "6px 8px", color: "var(--text)" }}>Ticket</th>
                          <th style={{ textAlign: "left", padding: "6px 8px", color: "var(--text)" }}>Assunto</th>
                          <th style={{ textAlign: "center", padding: "6px 8px", color: "var(--text)" }}>Status</th>
                          <th style={{ textAlign: "center", padding: "6px 8px", color: "var(--text)" }}>Categoria</th>
                          <th style={{ textAlign: "center", padding: "6px 8px", color: "var(--text)" }}>Urgência</th>
                          <th style={{ textAlign: "center", padding: "6px 8px", color: "var(--text)" }}>Agente</th>
                          <th style={{ textAlign: "center", padding: "6px 8px", color: "var(--text)" }}>Aberto em</th>
                          <th style={{ textAlign: "center", padding: "6px 8px", color: "var(--text)" }}>Vencimento</th>
                        </tr>
                      </thead>
                      <tbody>
                        {moreflexData.tickets.map((t, i) => (
                          <tr key={i} style={{ borderBottom: "1px solid var(--border)", background: t.vencido ? "#fef2f2" : "transparent" }}>
                            <td style={{ padding: "6px 8px", fontWeight: 600 }}>{t.numero}</td>
                            <td style={{ padding: "6px 8px", maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.assunto}</td>
                            <td style={{ textAlign: "center", padding: "6px 8px" }}>{t.status}</td>
                            <td style={{ textAlign: "center", padding: "6px 8px" }}>{t.categoria}</td>
                            <td style={{ textAlign: "center", padding: "6px 8px" }}>{t.urgencia}</td>
                            <td style={{ textAlign: "center", padding: "6px 8px" }}>{t.agente}</td>
                            <td style={{ textAlign: "center", padding: "6px 8px" }}>{t.aberto_em}</td>
                            <td style={{ textAlign: "center", padding: "6px 8px", color: t.vencido ? "#ef4444" : "inherit", fontWeight: t.vencido ? 700 : 400 }}>{t.vencimento_em || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
            </>;
          })()}

          </>}
        </>
      )}
    </div>
  );
}

/* ========================= Sub-components ========================= */

function StatCard({ color, icon, value, label, tooltip }) {
  return (
    <div style={{ ...styles.statCard, borderLeft: `4px solid ${color}`, position: "relative", cursor: tooltip ? "help" : "default" }} title={tooltip || ""}>
      <div style={styles.statRow}>
        <span style={styles.statIcon}>{icon}</span>
        <div>
          <span style={styles.statValue}>{value}</span>
          <span style={styles.statLabel}>{label}</span>
        </div>
      </div>
    </div>
  );
}

function PieChartCard({ data }) {
  return (
    <div>
      <div style={{ width: "100%", height: 240 }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={pieLabel} labelLine={false}>
              {data.map((_, i) => (<Cell key={i} fill={COLORS[i % COLORS.length]} />))}
            </Pie>
            <Tooltip formatter={(v, n) => [`${v} chamados`, n]} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 12, marginTop: 8 }}>
        {data.map((d, i) => (
          <span key={d.name} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: COLORS[i % COLORS.length], display: "inline-block" }} />
            {d.name}
          </span>
        ))}
      </div>
    </div>
  );
}

function CompareBars({ data, labelKey = "name", vertical = false }) {
  if (!data || data.length === 0) {
    return <div style={{ padding: 24, color: "var(--text)", fontSize: 13 }}>Sem dados para comparar</div>;
  }
  const totalAtual = data.reduce((s, d) => s + (Number(d.atual) || 0), 0);
  const totalAnterior = data.reduce((s, d) => s + (Number(d.anterior) || 0), 0);
  const deltaTotal = totalAnterior ? Math.round(((totalAtual - totalAnterior) / totalAnterior) * 100) : null;
  const height = Math.max(220, data.length * (vertical ? 42 : 30) + 40);
  const chart = vertical ? (
    <BarChart data={data} margin={{ top: 20, right: 40, left: 10, bottom: 5 }} barGap={2}>
      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
      <XAxis dataKey={labelKey} fontSize={10} tick={{ fill: "var(--text)" }} angle={-15} textAnchor="end" height={50} interval={0} />
      <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
      <Tooltip contentStyle={tooltipStyle} content={({ active, payload, label }) => {
        if (!active || !payload?.length) return null;
        const d = payload[0]?.payload || {};
        const delta = d.anterior ? Math.round(((d.atual - d.anterior) / d.anterior) * 100) : null;
        return (
          <div style={{ ...tooltipStyle, padding: 8 }}>
            <strong>{label}</strong><br/>
            Atual: {d.atual}<br/>
            Anterior: {d.anterior}
            {delta !== null && <><br/><span style={{ color: delta > 0 ? "#22c55e" : "#ef4444" }}>{delta > 0 ? "+" : ""}{delta}%</span></>}
          </div>
        );
      }} />
      <Legend wrapperStyle={{ fontSize: 11 }} />
      <Bar name="Atual" dataKey="atual" fill="#6366f1" radius={[4, 4, 0, 0]}>
        <LabelList dataKey="atual" position="top" fontSize={10} fontWeight={600} fill="var(--text-h)" />
      </Bar>
      <Bar name="Comparado" dataKey="anterior" fill="#94a3b8" radius={[4, 4, 0, 0]}>
        <LabelList dataKey="anterior" position="top" fontSize={10} fontWeight={600} fill="var(--text)" />
      </Bar>
    </BarChart>
  ) : (
    <BarChart data={data} layout="vertical" margin={{ top: 5, right: 60, left: 10, bottom: 5 }} barGap={2}>
      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
      <XAxis type="number" fontSize={11} tick={{ fill: "var(--text)" }} />
      <YAxis dataKey={labelKey} type="category" fontSize={10} tick={{ fill: "var(--text)" }} width={110} interval={0} />
      <Tooltip contentStyle={tooltipStyle} content={({ active, payload, label }) => {
        if (!active || !payload?.length) return null;
        const d = payload[0]?.payload || {};
        const delta = d.anterior ? Math.round(((d.atual - d.anterior) / d.anterior) * 100) : null;
        return (
          <div style={{ ...tooltipStyle, padding: 8 }}>
            <strong>{label}</strong><br/>
            Atual: {d.atual}<br/>
            Anterior: {d.anterior}
            {delta !== null && <><br/><span style={{ color: delta > 0 ? "#22c55e" : "#ef4444" }}>{delta > 0 ? "+" : ""}{delta}%</span></>}
          </div>
        );
      }} />
      <Legend wrapperStyle={{ fontSize: 11 }} />
      <Bar name="Atual" dataKey="atual" fill="#6366f1" radius={[0, 4, 4, 0]}>
        <LabelList dataKey="atual" position="right" fontSize={10} fontWeight={600} fill="var(--text-h)" />
      </Bar>
      <Bar name="Comparado" dataKey="anterior" fill="#94a3b8" radius={[0, 4, 4, 0]}>
        <LabelList dataKey="anterior" position="right" fontSize={10} fontWeight={600} fill="var(--text)" />
      </Bar>
    </BarChart>
  );
  return (
    <div style={{ width: "100%" }}>
      <div style={{ width: "100%", height }}>
        <ResponsiveContainer>{chart}</ResponsiveContainer>
      </div>
      <div style={{ display: "flex", gap: 16, justifyContent: "center", fontSize: 12, marginTop: 8, flexWrap: "wrap" }}>
        <span><strong style={{ color: "#6366f1" }}>Atual:</strong> {totalAtual}</span>
        <span><strong style={{ color: "#94a3b8" }}>Comparado:</strong> {totalAnterior}</span>
        {deltaTotal !== null && (
          <span style={{ color: deltaTotal > 0 ? "#22c55e" : deltaTotal < 0 ? "#ef4444" : "var(--text)", fontWeight: 600 }}>
            {deltaTotal > 0 ? "+" : ""}{deltaTotal}%
          </span>
        )}
      </div>
    </div>
  );
}

function CompareSeries({ data }) {
  if (!data || data.length === 0) {
    return <div style={{ padding: 24, color: "var(--text)", fontSize: 13 }}>Sem dados para comparar</div>;
  }
  return (
    <div style={{ width: "100%", height: 280 }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 20, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="label" fontSize={10} tick={{ fill: "var(--text)" }} />
          <YAxis fontSize={11} tick={{ fill: "var(--text)" }} />
          <Tooltip contentStyle={tooltipStyle} content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null;
            const d = payload[0]?.payload || {};
            const delta = d.anterior ? Math.round(((d.atual - d.anterior) / d.anterior) * 100) : null;
            return (
              <div style={{ ...tooltipStyle, padding: 8 }}>
                <strong>{label}</strong>{d.labelComp && <span style={{ opacity: .6 }}> vs {d.labelComp}</span>}<br/>
                Atual: {d.atual ?? "—"}<br/>
                Comparado: {d.anterior ?? "—"}
                {delta !== null && <><br/><span style={{ color: delta > 0 ? "#22c55e" : "#ef4444" }}>{delta > 0 ? "+" : ""}{delta}%</span></>}
              </div>
            );
          }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Line name="Atual" type="monotone" dataKey="atual" stroke="#6366f1" strokeWidth={2} dot={{ r: 3, fill: "#6366f1" }}>
            <LabelList dataKey="atual" position="top" fontSize={10} fontWeight={600} fill="#6366f1" />
          </Line>
          <Line name="Comparado" type="monotone" dataKey="anterior" stroke="#94a3b8" strokeWidth={2} strokeDasharray="5 5" dot={{ r: 3, fill: "#94a3b8" }}>
            <LabelList dataKey="anterior" position="bottom" fontSize={10} fontWeight={600} fill="#94a3b8" />
          </Line>
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ========================= Styles ========================= */

const tooltipStyle = { background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 13 };

const styles = {
  page: { maxWidth: 1200, margin: "0 auto", padding: "24px 32px 48px" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16, marginBottom: 32, paddingBottom: 20, borderBottom: "2px solid var(--border)" },
  logo: { fontSize: 22, margin: 0, letterSpacing: "-0.5px", fontWeight: 700 },
  headerActions: { display: "flex", gap: 10, alignItems: "center" },
  filterBar: { display: "flex", alignItems: "flex-end", gap: 16, flexWrap: "wrap", marginBottom: 24, padding: "16px 20px", borderRadius: 10, background: "var(--code-bg)", border: "1px solid var(--border)" },
  filterGroup: { display: "flex", flexDirection: "column", gap: 4 },
  filterLabel: { fontSize: 11, fontWeight: 600, color: "var(--text)", textTransform: "uppercase", letterSpacing: "0.5px" },
  filterSelect: { padding: "7px 12px", fontSize: 13, borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text-h)", cursor: "pointer" },
  filterInput: { padding: "7px 12px", fontSize: 13, borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text-h)" },
  btnPrimary: { padding: "10px 24px", fontSize: 14, fontWeight: 600, borderRadius: 8, border: "none", background: "var(--accent)", color: "#fff", cursor: "pointer" },
  btnOutline: { padding: "10px 20px", fontSize: 14, fontWeight: 500, borderRadius: 8, border: "1px solid var(--border)", background: "transparent", color: "var(--text)", cursor: "pointer" },
  btnAccent: { padding: "8px 18px", fontSize: 13, fontWeight: 600, borderRadius: 8, border: "none", background: "var(--accent)", color: "#fff", cursor: "pointer", whiteSpace: "nowrap" },
  btnFilterClear: { padding: "7px 14px", fontSize: 12, fontWeight: 600, borderRadius: 6, border: "1px solid var(--border)", background: "transparent", color: "var(--text)", cursor: "pointer" },
  statsGrid: { display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 20, marginBottom: 28 },
  statCard: { padding: "24px 28px", borderRadius: 12, background: "var(--code-bg)", display: "flex", flexDirection: "column", gap: 4, boxShadow: "0 1px 3px rgba(0,0,0,0.06)" },
  statRow: { display: "flex", alignItems: "center", gap: 16 },
  statIcon: { fontSize: 28, lineHeight: 1 },
  statValue: { fontSize: 36, fontWeight: 700, color: "var(--text-h)", lineHeight: 1, display: "block" },
  statLabel: { fontSize: 13, color: "var(--text)", fontWeight: 500, marginTop: 4, display: "block" },
  contentGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 },
  card: { padding: 28, borderRadius: 14, border: "1px solid var(--border)", background: "var(--bg)", boxShadow: "0 1px 4px rgba(0,0,0,0.04)" },
  cardHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  cardTitle: { fontSize: 17, margin: "0 0 16px", fontWeight: 600, letterSpacing: "-0.2px" },
  empty: { display: "flex", alignItems: "center", justifyContent: "center", minHeight: 300, borderRadius: 14, border: "2px dashed var(--border)" },
  emptyText: { fontSize: 16, color: "var(--text)" },
  loadingBox: { padding: 24, borderRadius: 10, background: "var(--accent-bg)", textAlign: "center" },
  loadingText: { margin: 0, color: "var(--accent)", fontWeight: 500 },
  analysisBox: { padding: 24, borderRadius: 10, background: "#0a0a0a", maxHeight: 400, overflow: "auto" },
  analysisPre: { margin: 0, whiteSpace: "pre-wrap", fontSize: 14, lineHeight: 1.7, color: "#22c55e", fontFamily: "var(--mono)" },
  placeholder: { fontSize: 14, color: "var(--text)", margin: 0 },
};
