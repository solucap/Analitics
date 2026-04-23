import express from "express";
import fetch from "node-fetch";
import cors from "cors";

const app = express();

app.use(cors());
app.use(express.json());

/* =========================
   TICKETS (Movidesk)
========================= */
app.get("/tickets", async (req, res) => {
  try {
    const { token } = req.query;

    const url = `https://api.movidesk.com/public/v1/tickets?token=${token}&$select=id,subject,status,urgency,createdDate,owner,ownerTeam,category`;

    const response = await fetch(url);

    if (!response.ok) {
      const text = await response.text();
      console.error("Erro Movidesk:", text);
      return res.status(500).json({ error: "Erro na API do Movidesk" });
    }

    const data = await response.json();
    res.json(data);

  } catch (err) {
    console.error("Erro backend:", err);
    res.status(500).json({ error: err.message });
  }
});

/* =========================
   IA - ANÁLISE
========================= */
app.post("/analyze", async (req, res) => {
  try {
    const { tickets } = req.body;

    const prompt = `
Você é um analista de suporte.

Analise os dados abaixo e responda:

1. Onde está o principal problema?
2. Qual equipe está sobrecarregada?
3. Existe gargalo?
4. 3 recomendações práticas

Dados:
${JSON.stringify(tickets.slice(0, 200))}
`;

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.CLAUDE_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-3-sonnet-20240229",
        max_tokens: 800,
        messages: [{ role: "user", content: prompt }]
      })
    });

    const data = await response.json();

    res.json({
      analysis: data?.content?.[0]?.text || "Sem resposta da IA"
    });

  } catch (err) {
    console.error("Erro IA:", err);
    res.status(500).json({ error: err.message });
  }
});

/* =========================
   IA - CHAT
========================= */
app.post("/chat", async (req, res) => {
  try {
    const { message, tickets } = req.body;

    const prompt = `
Você é um especialista em suporte técnico.

Responda a pergunta com base nos dados abaixo.

Pergunta:
${message}

Dados:
${JSON.stringify(tickets.slice(0, 200))}
`;

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.CLAUDE_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-3-sonnet-20240229",
        max_tokens: 800,
        messages: [{ role: "user", content: prompt }]
      })
    });

    const data = await response.json();

    res.json({
      reply: data?.content?.[0]?.text || "Sem resposta"
    });

  } catch (err) {
    console.error("Erro chat IA:", err);
    res.status(500).json({ error: err.message });
  }
});

app.listen(3000, () => {
  console.log("🚀 Backend rodando em http://localhost:3000");
});
