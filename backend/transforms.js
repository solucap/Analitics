/**
 * transforms.js — Transformacoes de dados (Power Query em JS)
 * Autor: Josimar Duarte do Nascimento
 */

// Transformações equivalentes ao Power Query

export function extrairAgente(responsavel) {
  if (!responsavel) return "";
  const partes = responsavel.trim().split(/\s+/);
  if (partes.length <= 1) return responsavel;
  return `${partes[0]} ${partes[partes.length - 1]}`;
}

export function calcularSituacaoTicket(status, justificativa) {
  if (!justificativa) return status || "";
  return `${status} - ${justificativa}`;
}

export function calcularStatusTicket(situacao) {
  const s = (situacao || "").toLowerCase();
  if (s === "fechado") return "Fechado";
  if (s.includes("resolvido")) return "Resolvido";
  if (s.includes("cancelado")) return "Cancelado";
  if (s.includes("aguardando")) return "Aguardando";
  if (s === "novo") return "Novo";
  if (s.includes("desenvolvimento")) return "Desenv.";
  return situacao || "Não Cadastrado";
}

export function calcularStatusMovidesk(statusTicket) {
  if (statusTicket === "Fechado" || statusTicket === "Resolvido") return "Resolvido";
  if (statusTicket === "Cancelado") return "Cancelado";
  if (statusTicket === "Aguardando" || statusTicket === "Desenv.") return "Aguardando";
  if (statusTicket === "Novo") return "Novo";
  return "Não Cadastrado";
}

export function calcularStatusVencimento(vencimentoEm, statusTicket) {
  const concluidos = ["Fechado", "Resolvido", "Cancelado"];
  if (concluidos.includes(statusTicket)) return "5 - Resolvidas";
  if (!vencimentoEm) return "6 - Sem vencimento";

  const hoje = new Date();
  const venc = new Date(vencimentoEm);
  if (venc < hoje) return "1 - Vencido";

  const diffDias = Math.ceil((venc - hoje) / (1000 * 60 * 60 * 24));

  if (diffDias <= 7) return "2 - Vence na semana";
  if (diffDias <= 15) return "3 - Vence em 15 dias";
  return "4 - Vence em 30+ dias";
}

export function calcularTempoVidaDias(resolvidoEm, abertoEm) {
  if (!resolvidoEm || !abertoEm) return null;
  const diff = new Date(resolvidoEm) - new Date(abertoEm);
  return Math.round((diff / (1000 * 60 * 60 * 24)) * 100) / 100;
}

function getISOWeekNumber(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

export function transformTicket(t) {
  const situacao = calcularSituacaoTicket(t.status, t.justificativa);
  const statusTicket = calcularStatusTicket(situacao);
  const statusMovidesk = calcularStatusMovidesk(statusTicket);

  const abertoEm = t.aberto_em ? new Date(t.aberto_em) : null;
  const resolvidoEm = t.resolvido_em ? new Date(t.resolvido_em) : null;

  return {
    agente: extrairAgente(t.responsavel),
    situacao_ticket: situacao,
    status_ticket: statusTicket,
    status_movidesk: statusMovidesk,
    status_vencimento: calcularStatusVencimento(t.vencimento_em, statusTicket),
    tempo_vida_dias: calcularTempoVidaDias(resolvidoEm, abertoEm),
    ano_abertura: abertoEm ? abertoEm.getFullYear() : null,
    mes_abertura: abertoEm ? abertoEm.getMonth() + 1 : null,
    semana_abertura: abertoEm ? getISOWeekNumber(abertoEm) : null,
    ano_resolvido: resolvidoEm ? resolvidoEm.getFullYear() : null,
    mes_resolvido: resolvidoEm ? resolvidoEm.getMonth() + 1 : null,
    semana_resolvido: resolvidoEm ? getISOWeekNumber(resolvidoEm) : null,
  };
}
