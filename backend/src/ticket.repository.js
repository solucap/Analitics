/**
 * ticket.repository.js — CRUD de tickets
 * Autor: Josimar Duarte do Nascimento
 * Responsabilidade: operacoes CRUD na tabela tickets.
 */

import pool from "../db.js";

/**
 * Busca tickets com filtro generico.
 */
export async function findTickets({ from, to, equipes, status, limit = 100 }) {
  const conditions = [];
  const params = [];

  if (from) { params.push(from); conditions.push(`aberto_em >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`aberto_em <= $${params.length}`); }
  if (equipes?.length) {
    const ph = equipes.map((_, i) => `$${params.length + i + 1}`).join(",");
    params.push(...equipes);
    conditions.push(`equipe IN (${ph})`);
  }
  if (status) { params.push(status); conditions.push(`status_ticket = $${params.length}`); }

  const where = conditions.length ? "WHERE " + conditions.join(" AND ") : "";
  params.push(limit);

  const r = await pool.query(
    `SELECT * FROM tickets ${where} ORDER BY aberto_em DESC LIMIT $${params.length}`,
    params
  );
  return r.rows;
}

/**
 * Busca um ticket pelo numero (movidesk_id).
 */
export async function findByMovideskId(movideskId) {
  const r = await pool.query("SELECT * FROM tickets WHERE numero = $1", [movideskId]);
  return r.rows[0] || null;
}
