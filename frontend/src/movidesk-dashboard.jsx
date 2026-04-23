import { useState, useCallback } from "react";
import {
  PieChart, Pie, Cell, Tooltip,
  BarChart, Bar, XAxis, YAxis,
  LineChart, Line, CartesianGrid, LabelList
} from "recharts";

export default function MovideskDashboard() {
  const [token, setToken] = useState("");
  const [tickets, setTickets] = useState([]);
  const [analysis, setAnalysis] = useState("");
  const [loadingAI, setLoadingAI] = useState(false);

  const fetchTickets = useCallback(async () => {
    const res = await fetch(`http://localhost:3000/tickets?token=${token}`);
    const data = await res.json();

    const flat = data.map(t => ({
      id: t.id,
      subject: t.subject,
      status: t.status,
      urgency: t.urgency,
      createdDate: t.createdDate,
      category: t.category,
      ownerName: t.owner?.businessName || "Sem agente",
      team: t.ownerTeam || "Sem equipe"
    }));

    setTickets(flat);
  }, [token]);

  const analisarIA = async () => {
    setLoadingAI(true);
    setAnalysis("");

    const res = await fetch("http://localhost:3000/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ tickets })
    });

    const data = await res.json();
    setAnalysis(data.analysis);
    setLoadingAI(false);
  };

  const statusData = Object.values(
    tickets.reduce((acc, t) => {
      acc[t.status] = acc[t.status] || { name: t.status, value: 0 };
      acc[t.status].value++;
      return acc;
    }, {})
  );

  const COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444"];

  return (
    <div style={{ padding: 20 }}>
      <h1>Movidesk Analytics + IA</h1>

      <input value={token} onChange={e => setToken(e.target.value)} />
      <button onClick={fetchTickets}>Conectar</button>

      <button onClick={analisarIA} style={{ marginLeft: 10 }}>
        🤖 Analisar com IA
      </button>

      {/* GRÁFICO */}
      <PieChart width={300} height={300}>
        <Pie data={statusData} dataKey="value" label>
          {statusData.map((e, i) => (
            <Cell key={i} fill={COLORS[i % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip />
      </PieChart>

      {/* RESULTADO IA */}
      {loadingAI && <p>IA analisando...</p>}

      {analysis && (
        <div style={{
          background: "#111",
          color: "#0f0",
          padding: 15,
          marginTop: 20
        }}>
          <h3>📊 Análise da IA</h3>
          <pre style={{ whiteSpace: "pre-wrap" }}>
            {analysis}
          </pre>
        </div>
      )}
    </div>
  );
}
