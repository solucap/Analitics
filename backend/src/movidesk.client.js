/**
 * movidesk.client.js — Cliente API Movidesk
 * Autor: Josimar Duarte do Nascimento
 * Responsabilidade: comunicacao com a API REST do Movidesk.
 * Nao conhece banco de dados nem regras de negocio.
 */

import fetch from "node-fetch";

const FIELDS = [
  "id", "subject", "status", "urgency", "createdDate", "closedIn",
  "resolvedIn", "lastUpdate", "owner", "ownerTeam", "category",
  "origin", "justification", "type", "tags",
  "slaSolutionDate", "parentTickets", "childrenTickets",
  "actions"
].join(",");

const PAGE_SIZE = 1000;

/**
 * Busca tickets da API do Movidesk com paginacao automatica.
 *
 * @param {string} token - Token da API Movidesk
 * @param {object} options
 * @param {string} options.startDate - Data inicio (YYYY-MM-DD)
 * @param {string} options.filterField - Campo para filtrar (createdDate ou lastUpdate)
 * @returns {Promise<object[]>} Array de tickets brutos da API
 */
export async function fetchTickets(token, options = {}) {
  const {
    startDate,
    filterField = "createdDate"
  } = options;

  const defaultStart = new Date();
  defaultStart.setDate(defaultStart.getDate() - 90);
  const filterDate = startDate || defaultStart.toISOString().slice(0, 10);
  const filter = `${filterField} ge ${filterDate}T00:00:00.00z`;

  let allTickets = [];
  let skip = 0;

  while (true) {
    const url = `https://api.movidesk.com/public/v1/tickets?token=${token}&$select=${FIELDS}&$expand=owner&$top=${PAGE_SIZE}&$skip=${skip}&$orderby=createdDate desc&$filter=${encodeURIComponent(filter)}`;

    const response = await fetch(url);

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Movidesk API error (${response.status}): ${text}`);
    }

    const data = await response.json();
    allTickets = allTickets.concat(data);

    console.log(`  📥 Página ${Math.floor(skip / PAGE_SIZE) + 1}: ${data.length} tickets (total: ${allTickets.length})`);

    if (data.length < PAGE_SIZE) break;
    skip += PAGE_SIZE;
  }

  return allTickets;
}

/**
 * Busca tickets atualizados recentemente (sync incremental).
 * Usa lastUpdate em vez de createdDate para pegar mudancas de status.
 *
 * @param {string} token
 * @param {number} diasAtras - Quantos dias atras buscar (default: 3)
 * @returns {Promise<object[]>}
 */
export async function fetchUpdatedTickets(token, diasAtras = 3) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - diasAtras);

  return fetchTickets(token, {
    startDate: startDate.toISOString().slice(0, 10),
    filterField: "lastUpdate"
  });
}
