/**
 * api-sync.js — Sincronizacao com API Movidesk
 * Autor: Josimar Duarte do Nascimento
 */

import fetch from "node-fetch";
import pool from "./db.js";
import { transformTicket } from "./transforms.js";

const FIELDS = [
  "id", "subject", "status", "urgency", "createdDate", "closedIn",
  "resolvedIn", "reopenedIn", "lastUpdate", "owner", "ownerTeam", "category",
  "origin", "justification", "type", "tags",
  "slaSolutionDate", "slaRealResponseDate", "parentTickets", "childrenTickets"
].join(",");

const PAGE_SIZE = 1000;

export async function syncFromApi(token, startDate) {
  const defaultStart = new Date();
  defaultStart.setDate(defaultStart.getDate() - 90);
  const filterDate = startDate || defaultStart.toISOString().slice(0, 10);
  const filter = `createdDate ge ${filterDate}T00:00:00.00z`;

  let allTickets = [];
  let skip = 0;

  while (true) {
    const url = `https://api.movidesk.com/public/v1/tickets?token=${token}&$select=${FIELDS}&$expand=owner,actions($select=id),clients($select=businessName,email)&$top=${PAGE_SIZE}&$skip=${skip}&$orderby=createdDate desc&$filter=${encodeURIComponent(filter)}`;

    const response = await fetch(url);
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`API Movidesk error: ${text}`);
    }

    const data = await response.json();
    allTickets = allTickets.concat(data);

    console.log(`📥 Página ${Math.floor(skip / PAGE_SIZE) + 1}: ${data.length} tickets (total: ${allTickets.length})`);

    if (data.length < PAGE_SIZE) break;
    skip += PAGE_SIZE;
  }

  // Log do primeiro ticket para debug dos campos
  if (allTickets.length > 0) {
    const t = allTickets[0];
    console.log("🔍 Owner exemplo:", JSON.stringify(t.owner));
    console.log("🔍 Campos:", Object.keys(t).join(", "));
  }

  // Códigos de origem da API Movidesk
  const ORIGIN_MAP = {
    1: "Gatilho do sistema",
    2: "Agente",
    3: "E-mail",
    4: "Cliente",
    5: "Chat online",
    6: "Mensagem offline",
    9: "Telefone",
  };

  let inserted = 0;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    for (const t of allTickets) {
      const raw = {
        numero: t.id,
        aberto_em: t.createdDate ? t.createdDate.slice(0, 10) : null,
        criado_por: null,
        fechado_em: t.closedIn ? t.closedIn.slice(0, 10) : null,
        status: t.status,
        responsavel: t.owner?.businessName || t.owner?.name || t.owner?.profileName || "",
        resolvido_em: t.resolvedIn ? t.resolvedIn.slice(0, 10) : null,
        equipe: t.ownerTeam || "",
        origem: ORIGIN_MAP[Number(t.origin)] || ORIGIN_MAP[t.origin] || `Origem ${t.origin}`,
        categoria: t.category || "",
        urgencia: t.urgency || "",
        justificativa: t.justification || "",
        vencimento_em: t.slaSolutionDate || null,
        tipo: t.type || "",
        tags: Array.isArray(t.tags) ? t.tags.join(", ") : (t.tags || ""),
        tickets_pais: Array.isArray(t.parentTickets) ? t.parentTickets.join(", ") : "",
        tickets_filhos: Array.isArray(t.childrenTickets) ? t.childrenTickets.join(", ") : "",
        qtd_acoes: Array.isArray(t.actions) ? t.actions.length : 0,
        cliente_org: (() => {
          if (!Array.isArray(t.clients) || !t.clients.length) return "";
          const email = t.clients[0].email || "";
          const domain = email.split("@")[1] || "";
          if (domain) {
            const name = domain.split(".")[0];
            return name.charAt(0).toUpperCase() + name.slice(1);
          }
          return t.clients[0].businessName || "";
        })(),
        cliente_pessoa: Array.isArray(t.clients) && t.clients.length > 0 ? t.clients[0].businessName || "" : "",
        primeira_resposta_em: t.slaRealResponseDate || null,
        reaberto_em: t.reopenedIn || null,
        assunto: t.subject || "",
      };

      const calc = transformTicket(raw);

      // Tempo de vida preciso (usando timestamps completos da API)
      if (t.resolvedIn && t.createdDate) {
        const diffMs = new Date(t.resolvedIn) - new Date(t.createdDate);
        if (diffMs > 0) {
          calc.tempo_vida_dias = Math.round((diffMs / (1000 * 60 * 60 * 24)) * 100) / 100;
          calc.tempo_vida_minutos = Math.round(diffMs / 60000);
        }
      }

      // FRT: tempo primeira resposta em minutos
      let tempoPrimeiraRespostaMin = null;
      if (raw.primeira_resposta_em && t.createdDate) {
        const diff = new Date(raw.primeira_resposta_em) - new Date(t.createdDate);
        if (diff > 0) tempoPrimeiraRespostaMin = Math.round(diff / 60000);
      }

      // FCR: resolvido com poucas ações e sem reabertura
      const isFcr = calc.status_ticket === 'Resolvido' && raw.qtd_acoes <= 3 && raw.qtd_acoes > 0 && !raw.reaberto_em;

      // Moreflex: identificar pelo email do cliente
      const isMoreflex = Array.isArray(t.clients) && t.clients.some(c => (c.email || "").toLowerCase().includes("moreflex"));

      await client.query(`
        INSERT INTO tickets (
          numero, aberto_em, criado_por, fechado_em, status, responsavel,
          resolvido_em, equipe, origem, categoria, urgencia, justificativa,
          vencimento_em, tipo, tags, tickets_pais, tickets_filhos, qtd_acoes,
          cliente_org, cliente_pessoa,
          agente, situacao_ticket, status_ticket, status_movidesk,
          status_vencimento, tempo_vida_dias, ano_abertura, mes_abertura,
          semana_abertura, ano_resolvido, mes_resolvido, semana_resolvido,
          primeira_resposta_em, reaberto_em, tempo_primeira_resposta_min, fcr_bool,
          tempo_vida_minutos, assunto, is_moreflex
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
          $21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,
          $33,$34,$35,$36,$37,$38,$39
        )
        ON CONFLICT (numero) DO UPDATE SET
          fechado_em=$4, status=$5, responsavel=$6, resolvido_em=$7,
          equipe=$8, origem=$9, categoria=$10, urgencia=$11, justificativa=$12, vencimento_em=$13, qtd_acoes=$18,
          cliente_org=$19, cliente_pessoa=$20,
          agente=$21, situacao_ticket=$22, status_ticket=$23, status_movidesk=$24,
          status_vencimento=$25, tempo_vida_dias=$26,
          ano_resolvido=$30, mes_resolvido=$31, semana_resolvido=$32,
          primeira_resposta_em=$33, reaberto_em=$34, tempo_primeira_resposta_min=$35, fcr_bool=$36,
          tempo_vida_minutos=$37, assunto=$38, is_moreflex=$39,
          importado_em=NOW()
      `, [
        raw.numero, raw.aberto_em, raw.criado_por, raw.fechado_em, raw.status,
        raw.responsavel, raw.resolvido_em, raw.equipe, raw.origem, raw.categoria,
        raw.urgencia, raw.justificativa, raw.vencimento_em, raw.tipo, raw.tags,
        raw.tickets_pais, raw.tickets_filhos, raw.qtd_acoes,
        raw.cliente_org, raw.cliente_pessoa,
        calc.agente, calc.situacao_ticket, calc.status_ticket, calc.status_movidesk,
        calc.status_vencimento, calc.tempo_vida_dias, calc.ano_abertura, calc.mes_abertura,
        calc.semana_abertura, calc.ano_resolvido, calc.mes_resolvido, calc.semana_resolvido,
        raw.primeira_resposta_em, raw.reaberto_em, tempoPrimeiraRespostaMin, isFcr,
        calc.tempo_vida_minutos || null, raw.assunto, isMoreflex,
      ]);

      inserted++;
    }

    await client.query(`
      INSERT INTO imports (filename, total_rows) VALUES ($1, $2)
    `, [`api-sync-${new Date().toISOString().slice(0, 10)}`, inserted]);

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  console.log(`✅ Sincronização concluída: ${inserted} tickets salvos no PostgreSQL`);
  return { total: inserted };
}
