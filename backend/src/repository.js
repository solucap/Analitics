/**
 * repository.js — Operacoes de banco de dados
 * Autor: Josimar Duarte do Nascimento
 * Responsabilidade: todas as operacoes de banco de dados.
 * Nao conhece API nem regras de negocio.
 */

import pool from "../db.js";

// ============================================================
// TICKETS RAW
// ============================================================

/**
 * Salva o JSON bruto da API na tabela tickets_raw.
 * Usa UPSERT para nao duplicar.
 *
 * @param {object} client - Conexao do pool (dentro de transacao)
 * @param {number} movideskId
 * @param {object} jsonData - JSON completo da API
 * @param {string} source - 'api' ou 'csv'
 * @returns {number} ID do registro raw
 */
export async function upsertTicketRaw(client, movideskId, jsonData, source = "api") {
  const result = await client.query(`
    INSERT INTO tickets_raw (movidesk_id, data, source, updated_at)
    VALUES ($1, $2, $3, NOW())
    ON CONFLICT (movidesk_id) DO UPDATE SET
      data = $2,
      source = $3,
      updated_at = NOW()
    RETURNING id
  `, [movideskId, JSON.stringify(jsonData), source]);

  return result.rows[0].id;
}

// ============================================================
// TICKETS V2 (processados)
// ============================================================

/**
 * Busca o status e responsavel atuais de um ticket.
 * Usado para detectar mudancas e registrar historico.
 *
 * @param {object} client
 * @param {number} movideskId
 * @returns {object|null} { status_normalizado, responsavel_nome, equipe, justificativa }
 */
export async function getTicketAtual(client, movideskId) {
  const result = await client.query(
    `SELECT status_normalizado, responsavel_nome, equipe, justificativa
     FROM tickets_v2 WHERE movidesk_id = $1`,
    [movideskId]
  );
  return result.rows[0] || null;
}

/**
 * Insere ou atualiza um ticket processado na tabela tickets_v2.
 *
 * @param {object} client
 * @param {object} ticket - Objeto transformado do transforms.js
 * @param {number} rawId - ID do registro na tickets_raw
 * @returns {{ action: 'inserted'|'updated'|'unchanged' }}
 */
export async function upsertTicketV2(client, ticket, rawId) {
  const result = await client.query(`
    INSERT INTO tickets_v2 (
      movidesk_id,
      aberto_em, fechado_em, resolvido_em, vencimento_em,
      status_original, urgencia_original, categoria_original, origem_codigo,
      status_normalizado, status_agrupado, urgencia_normalizada, categoria_agrupada, origem_nome,
      responsavel_nome, agente, equipe, criado_por, primeiro_responsavel,
      justificativa, servico, tipo, tags,
      cliente_org, cliente_pessoa,
      ticket_pai_id, tickets_filhos_ids,
      tempo_vida_minutos, qtd_acoes, fcr,
      ano_abertura, mes_abertura, semana_abertura, dia_semana_abertura,
      ano_resolucao, mes_resolucao, semana_resolucao,
      sla_status, raw_id
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
      $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
      $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
      $31, $32, $33, $34, $35, $36, $37, $38
    )
    ON CONFLICT (movidesk_id) DO UPDATE SET
      fechado_em = EXCLUDED.fechado_em,
      resolvido_em = EXCLUDED.resolvido_em,
      vencimento_em = EXCLUDED.vencimento_em,
      status_original = EXCLUDED.status_original,
      status_normalizado = EXCLUDED.status_normalizado,
      status_agrupado = EXCLUDED.status_agrupado,
      urgencia_original = EXCLUDED.urgencia_original,
      urgencia_normalizada = EXCLUDED.urgencia_normalizada,
      categoria_original = EXCLUDED.categoria_original,
      categoria_agrupada = EXCLUDED.categoria_agrupada,
      origem_codigo = EXCLUDED.origem_codigo,
      origem_nome = EXCLUDED.origem_nome,
      responsavel_nome = EXCLUDED.responsavel_nome,
      agente = EXCLUDED.agente,
      equipe = EXCLUDED.equipe,
      justificativa = EXCLUDED.justificativa,
      tipo = EXCLUDED.tipo,
      tags = EXCLUDED.tags,
      ticket_pai_id = EXCLUDED.ticket_pai_id,
      tickets_filhos_ids = EXCLUDED.tickets_filhos_ids,
      tempo_vida_minutos = EXCLUDED.tempo_vida_minutos,
      qtd_acoes = EXCLUDED.qtd_acoes,
      ano_resolucao = EXCLUDED.ano_resolucao,
      mes_resolucao = EXCLUDED.mes_resolucao,
      semana_resolucao = EXCLUDED.semana_resolucao,
      sla_status = EXCLUDED.sla_status,
      raw_id = EXCLUDED.raw_id,
      updated_at = NOW()
    RETURNING (xmax = 0) AS is_insert
  `, [
    ticket.movidesk_id,
    ticket.aberto_em, ticket.fechado_em, ticket.resolvido_em, ticket.vencimento_em,
    ticket.status_original, ticket.urgencia_original, ticket.categoria_original, ticket.origem_codigo,
    ticket.status_normalizado, ticket.status_agrupado, ticket.urgencia_normalizada,
    ticket.categoria_agrupada, ticket.origem_nome,
    ticket.responsavel_nome, ticket.agente, ticket.equipe, ticket.criado_por, ticket.primeiro_responsavel,
    ticket.justificativa, ticket.servico, ticket.tipo, ticket.tags,
    ticket.cliente_org, ticket.cliente_pessoa,
    ticket.ticket_pai_id, ticket.tickets_filhos_ids,
    ticket.tempo_vida_minutos, ticket.qtd_acoes, ticket.fcr,
    ticket.ano_abertura, ticket.mes_abertura, ticket.semana_abertura, ticket.dia_semana_abertura,
    ticket.ano_resolucao, ticket.mes_resolucao, ticket.semana_resolucao,
    ticket.sla_status, rawId
  ]);

  return {
    action: result.rows[0].is_insert ? "inserted" : "updated"
  };
}

// ============================================================
// HISTORICO DE STATUS
// ============================================================

/**
 * Registra uma mudanca de status no historico.
 *
 * @param {object} client
 * @param {object} params
 */
export async function insertStatusHistory(client, {
  movideskId, statusAnterior, statusNovo, equipe, responsavel, justificativa
}) {
  await client.query(`
    INSERT INTO ticket_status_history (
      movidesk_id, status_anterior, status_novo,
      equipe, responsavel, justificativa, changed_at
    ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
  `, [movideskId, statusAnterior, statusNovo, equipe, responsavel, justificativa]);
}

// ============================================================
// IMPORTS V2
// ============================================================

/**
 * Cria um registro de importacao com status 'running'.
 *
 * @param {object} client
 * @param {object} params
 * @returns {number} ID da importacao
 */
export async function createImport(client, { source, filterStart, filterEnd }) {
  const result = await client.query(`
    INSERT INTO imports_v2 (source, filter_start, filter_end, status)
    VALUES ($1, $2, $3, 'running')
    RETURNING id
  `, [source, filterStart, filterEnd]);

  return result.rows[0].id;
}

/**
 * Finaliza uma importacao com as metricas coletadas.
 *
 * @param {object} client
 * @param {number} importId
 * @param {object} metrics
 */
export async function finishImport(client, importId, {
  status, totalFetched, totalInserted, totalUpdated, totalUnchanged, totalErrors, durationMs, errorMessage
}) {
  await client.query(`
    UPDATE imports_v2 SET
      status = $2,
      total_fetched = $3,
      total_inserted = $4,
      total_updated = $5,
      total_unchanged = $6,
      total_errors = $7,
      duration_ms = $8,
      error_message = $9,
      finished_at = NOW()
    WHERE id = $1
  `, [importId, status, totalFetched, totalInserted, totalUpdated, totalUnchanged, totalErrors, durationMs, errorMessage]);
}

// ============================================================
// UTILITARIOS
// ============================================================

/**
 * Retorna uma conexao do pool para uso em transacoes.
 */
export async function getClient() {
  return pool.connect();
}

export { pool };
