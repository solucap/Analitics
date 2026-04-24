/**
 * sync.service.js — Servico de sincronizacao
 * Autor: Josimar Duarte do Nascimento
 * Responsabilidade: orquestrar a sincronizacao.
 * Conecta o client (API), transforms (regras) e repository (banco).
 */

import { fetchTickets, fetchUpdatedTickets } from "./movidesk.client.js";
import { transformTicket } from "./transforms.js";
import {
  getClient,
  upsertTicketRaw,
  getTicketAtual,
  upsertTicketV2,
  insertStatusHistory,
  createImport,
  finishImport,
} from "./repository.js";

/**
 * Sincronizacao completa: busca tickets da API e salva no banco.
 *
 * @param {string} token - Token da API Movidesk
 * @param {object} options
 * @param {string} options.startDate - Data inicio do filtro (YYYY-MM-DD)
 * @param {boolean} options.incremental - Se true, busca por lastUpdate (ultimos 3 dias)
 * @returns {object} Metricas da sincronizacao
 */
export async function syncFromApi(token, options = {}) {
  const { startDate, incremental = false } = options;
  const startTime = Date.now();

  // Metricas
  const metrics = {
    totalFetched: 0,
    totalInserted: 0,
    totalUpdated: 0,
    totalUnchanged: 0,
    totalErrors: 0,
    statusChanges: 0,
  };

  // 1. Buscar tickets da API
  console.log(`🔄 Sync ${incremental ? "incremental (lastUpdate, 3 dias)" : "completo"}...`);

  let rawTickets;
  if (incremental) {
    rawTickets = await fetchUpdatedTickets(token, 3);
  } else {
    rawTickets = await fetchTickets(token, { startDate });
  }

  metrics.totalFetched = rawTickets.length;
  console.log(`  📊 ${rawTickets.length} tickets buscados da API`);

  if (rawTickets.length === 0) {
    console.log("  ✅ Nenhum ticket para processar");
    return { total: 0, metrics };
  }

  // 2. Processar em transacao
  const client = await getClient();

  // Registrar importacao
  const filterStart = startDate || null;
  const filterEnd = new Date().toISOString().slice(0, 10);
  let importId;

  try {
    await client.query("BEGIN");

    importId = await createImport(client, {
      source: "api",
      filterStart,
      filterEnd,
    });

    // 3. Para cada ticket: raw -> transform -> upsert -> historico
    for (const rawApiTicket of rawTickets) {
      try {
        // 3a. Salvar JSON bruto
        const rawId = await upsertTicketRaw(client, rawApiTicket.id, rawApiTicket, "api");

        // 3b. Transformar
        const transformed = transformTicket(rawApiTicket);

        // 3c. Verificar status atual (para historico)
        const ticketAtual = await getTicketAtual(client, rawApiTicket.id);

        // 3d. Upsert no tickets_v2
        const { action } = await upsertTicketV2(client, transformed, rawId);

        if (action === "inserted") {
          metrics.totalInserted++;
        } else {
          metrics.totalUpdated++;
        }

        // 3e. Registrar mudanca de status (se houve)
        if (ticketAtual && ticketAtual.status_normalizado !== transformed.status_normalizado) {
          await insertStatusHistory(client, {
            movideskId: rawApiTicket.id,
            statusAnterior: ticketAtual.status_normalizado,
            statusNovo: transformed.status_normalizado,
            equipe: transformed.equipe,
            responsavel: transformed.responsavel_nome,
            justificativa: transformed.justificativa,
          });
          metrics.statusChanges++;
        }

        // 3f. Registrar mudanca de responsavel (se houve)
        if (ticketAtual && ticketAtual.responsavel_nome !== transformed.responsavel_nome && transformed.responsavel_nome) {
          await insertStatusHistory(client, {
            movideskId: rawApiTicket.id,
            statusAnterior: `Resp: ${ticketAtual.responsavel_nome || "nenhum"}`,
            statusNovo: `Resp: ${transformed.responsavel_nome}`,
            equipe: transformed.equipe,
            responsavel: transformed.responsavel_nome,
            justificativa: "Mudança de responsável",
          });
        }

      } catch (err) {
        metrics.totalErrors++;
        console.error(`  ❌ Erro no ticket ${rawApiTicket.id}:`, err.message);
      }
    }

    // 4. Finalizar importacao com sucesso
    const durationMs = Date.now() - startTime;

    await finishImport(client, importId, {
      status: "completed",
      totalFetched: metrics.totalFetched,
      totalInserted: metrics.totalInserted,
      totalUpdated: metrics.totalUpdated,
      totalUnchanged: metrics.totalUnchanged,
      totalErrors: metrics.totalErrors,
      durationMs,
      errorMessage: null,
    });

    await client.query("COMMIT");

    // 5. Log resultado
    console.log(`  ✅ Sync concluído em ${(durationMs / 1000).toFixed(1)}s`);
    console.log(`     Inseridos: ${metrics.totalInserted} | Atualizados: ${metrics.totalUpdated} | Erros: ${metrics.totalErrors}`);
    if (metrics.statusChanges > 0) {
      console.log(`     Mudanças de status: ${metrics.statusChanges}`);
    }

    return {
      total: metrics.totalInserted + metrics.totalUpdated,
      metrics,
    };

  } catch (err) {
    await client.query("ROLLBACK");

    // Registrar falha na importacao
    if (importId) {
      try {
        const errorClient = await getClient();
        await finishImport(errorClient, importId, {
          status: "failed",
          totalFetched: metrics.totalFetched,
          totalInserted: metrics.totalInserted,
          totalUpdated: metrics.totalUpdated,
          totalUnchanged: 0,
          totalErrors: metrics.totalErrors,
          durationMs: Date.now() - startTime,
          errorMessage: err.message,
        });
        errorClient.release();
      } catch {}
    }

    throw err;
  } finally {
    client.release();
  }
}

/**
 * Compatibilidade com o server.js atual.
 * Mantém a mesma assinatura da funcao antiga.
 *
 * @param {string} token
 * @param {string} startDate
 */
export async function syncFromApiLegacy(token, startDate) {
  return syncFromApi(token, { startDate, incremental: false });
}
