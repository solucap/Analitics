/**
 * transforms.js (v2) — Transformacoes de dados
 * Autor: Josimar Duarte do Nascimento
 * Responsabilidade: transformar dados brutos da API em formato normalizado.
 * Equivalente ao Power Query do Excel.
 * Nao conhece banco de dados nem API.
 */

// ============================================================
// MAPEAMENTOS (podem ser movidos para lookup tables no futuro)
// ============================================================

const ORIGIN_MAP = {
  1: "Gatilho do sistema",
  2: "Agente",
  3: "E-mail",
  4: "Cliente",
  5: "Chat online",
  6: "Mensagem offline",
  9: "Telefone",
};

const URGENCIA_MAP = {
  "1 - Crítico": { normalizada: "Critico", ordem: 1 },
  "2 - Alta": { normalizada: "Alta", ordem: 2 },
  "3 - Média": { normalizada: "Media", ordem: 3 },
  "4 - Baixa": { normalizada: "Baixa", ordem: 4 },
  "5 - Agendamento": { normalizada: "Baixa", ordem: 4 },
  "6 - Não definida": { normalizada: "Baixa", ordem: 4 },
};

const CATEGORIA_MAP = {
  "BUG (Erros)": "BUG",
  "Dúvidas": "Incidentes",
  "Incidentes (Instabilidades)": "Incidentes",
  "Solicitações de Serviço": "Solic. Servico",
  "Sugestão de Melhorias": "Melhorias",
  "Novas Funcionalidades": "Melhorias",
};

// ============================================================
// FUNCOES DE TRANSFORMACAO
// ============================================================

/**
 * Extrai primeiro + ultimo nome do responsavel.
 * "Josimar Duarte do Nascimento" -> "Josimar Nascimento"
 */
export function extrairAgente(responsavel) {
  if (!responsavel) return null;
  const partes = responsavel.trim().split(/\s+/);
  if (partes.length <= 1) return responsavel;
  return `${partes[0]} ${partes[partes.length - 1]}`;
}

/**
 * Normaliza o status do Movidesk para valores padrao.
 */
export function normalizarStatus(status, justificativa) {
  const s = (status || "").toLowerCase();

  if (s === "fechado") return "Fechado";
  if (s.includes("resolvido")) return "Resolvido";
  if (s.includes("cancelado")) return "Cancelado";
  if (s.includes("aguardando")) return "Aguardando";
  if (s === "novo") return "Novo";
  if (s.includes("desenvolvimento")) return "Desenv.";
  if (s.includes("em atendimento")) return "Em atendimento";

  return status || "Novo";
}

/**
 * Agrupa o status normalizado em categorias simplificadas.
 */
export function agruparStatus(statusNormalizado) {
  const encerrados = ["Fechado", "Resolvido", "Cancelado"];
  if (encerrados.includes(statusNormalizado)) return "Encerrado";
  return "Aguardando"; // Aguardando, Novo, Desenv., Em atendimento
}

/**
 * Normaliza a urgencia removendo o codigo numerico.
 */
export function normalizarUrgencia(urgencia) {
  const mapeado = URGENCIA_MAP[urgencia];
  return mapeado ? mapeado.normalizada : "Baixa";
}

/**
 * Agrupa a categoria em valores simplificados.
 */
export function agruparCategoria(categoria) {
  return CATEGORIA_MAP[categoria] || "Outros";
}

/**
 * Converte o codigo de origem da API para nome legivel.
 */
export function mapearOrigem(codigoOrigem) {
  return ORIGIN_MAP[Number(codigoOrigem)] || `Origem ${codigoOrigem}`;
}

/**
 * Calcula a diferenca em minutos entre duas datas.
 * Retorna null se alguma data estiver ausente.
 */
export function calcularTempoVidaMinutos(dataFim, dataInicio) {
  if (!dataFim || !dataInicio) return null;
  const diff = new Date(dataFim) - new Date(dataInicio);
  return Math.round(diff / 60000); // milissegundos -> minutos
}

/**
 * Calcula o numero da semana ISO de uma data.
 */
function getISOWeekNumber(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

/**
 * Calcula o status de SLA em tempo real.
 */
export function calcularSLA(vencimentoEm, statusAgrupado) {
  if (statusAgrupado === "Encerrado") return "Resolvido";
  if (!vencimentoEm) return "Sem vencimento";

  const hoje = new Date();
  const venc = new Date(vencimentoEm);
  if (venc < hoje) return "Vencido";

  const diffDias = Math.ceil((venc - hoje) / (1000 * 60 * 60 * 24));
  if (diffDias <= 7) return "Vence na semana";
  if (diffDias <= 15) return "Vence em 15 dias";
  return "Vence em 30+ dias";
}

// ============================================================
// TRANSFORMACAO PRINCIPAL
// ============================================================

/**
 * Transforma um ticket bruto da API Movidesk em formato normalizado
 * para a tabela tickets_v2.
 *
 * @param {object} raw - Ticket bruto da API Movidesk
 * @returns {object} Ticket processado pronto para inserir no banco
 */
export function transformTicket(raw) {
  const statusNormalizado = normalizarStatus(raw.status, raw.justification);
  const statusAgrupado = agruparStatus(statusNormalizado);

  const abertoEm = raw.createdDate || null;
  const resolvidoEm = raw.resolvedIn || null;
  const fechadoEm = raw.closedIn || null;
  const vencimentoEm = raw.slaSolutionDate || null;

  const abertoDate = abertoEm ? new Date(abertoEm) : null;

  return {
    movidesk_id: raw.id,

    // Datas
    aberto_em: abertoEm,
    fechado_em: fechadoEm,
    resolvido_em: resolvidoEm,
    vencimento_em: vencimentoEm,

    // Classificacao original
    status_original: raw.status || null,
    urgencia_original: raw.urgency || null,
    categoria_original: raw.category || null,
    origem_codigo: raw.origin != null ? Number(raw.origin) : null,

    // Classificacao normalizada
    status_normalizado: statusNormalizado,
    status_agrupado: statusAgrupado,
    urgencia_normalizada: normalizarUrgencia(raw.urgency),
    categoria_agrupada: agruparCategoria(raw.category),
    origem_nome: mapearOrigem(raw.origin),

    // Pessoas
    responsavel_nome: raw.owner?.businessName || raw.owner?.name || raw.owner?.profileName || null,
    agente: extrairAgente(raw.owner?.businessName || raw.owner?.name || raw.owner?.profileName || ""),
    equipe: raw.ownerTeam || null,
    criado_por: null, // API nao retorna diretamente
    primeiro_responsavel: null,

    // Classificacao
    justificativa: raw.justification || null,
    servico: null, // API nao retorna diretamente como campo simples
    tipo: raw.type || null,
    tags: Array.isArray(raw.tags) ? raw.tags.join(", ") : (raw.tags || null),

    // Cliente
    cliente_org: null,
    cliente_pessoa: null,

    // Relacionamentos
    ticket_pai_id: Array.isArray(raw.parentTickets) && raw.parentTickets.length > 0
      ? raw.parentTickets[0] : null,
    tickets_filhos_ids: Array.isArray(raw.childrenTickets) && raw.childrenTickets.length > 0
      ? raw.childrenTickets : null,

    // Metricas
    tempo_vida_minutos: calcularTempoVidaMinutos(resolvidoEm || fechadoEm, abertoEm),
    qtd_acoes: Array.isArray(raw.actions) ? raw.actions.length : 0,
    fcr: false, // API nao retorna diretamente

    // Campos de data agregados
    ano_abertura: abertoDate ? abertoDate.getFullYear() : null,
    mes_abertura: abertoDate ? abertoDate.getMonth() + 1 : null,
    semana_abertura: abertoDate ? getISOWeekNumber(abertoDate) : null,
    dia_semana_abertura: abertoDate ? abertoDate.getDay() : null,
    ano_resolucao: resolvidoEm ? new Date(resolvidoEm).getFullYear() : null,
    mes_resolucao: resolvidoEm ? new Date(resolvidoEm).getMonth() + 1 : null,
    semana_resolucao: resolvidoEm ? getISOWeekNumber(new Date(resolvidoEm)) : null,

    // SLA
    sla_status: calcularSLA(vencimentoEm, statusAgrupado),
  };
}
