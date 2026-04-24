/**
 * db.js — Conexao PostgreSQL
 * Autor: Josimar Duarte do Nascimento
 */

import pg from "pg";

const pool = new pg.Pool({
  host: process.env.PG_HOST || "localhost",
  port: process.env.PG_PORT || 5432,
  database: process.env.PG_DB || "solucap_analytics",
  user: process.env.PG_USER || "solucap",
  password: process.env.PG_PASSWORD || "solucap2026",
});

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tickets (
      numero              INTEGER PRIMARY KEY,
      numero_destino      TEXT,
      aberto_em           DATE,
      criado_por          TEXT,
      fechado_em          DATE,
      status              TEXT,
      responsavel         TEXT,
      resolvido_em        DATE,
      equipe              TEXT,
      origem              TEXT,
      primeiro_responsavel TEXT,
      tempo_espera_fila   TEXT,
      tempo_vida_desc_parado_corridas TEXT,
      tempo_vida_desc_parado_uteis    TEXT,
      tempo_vida_corridas TEXT,
      tempo_vida_uteis    TEXT,
      tempo_parado_corridas TEXT,
      tempo_parado_uteis  TEXT,
      tempo_trabalhado    TEXT,
      tipo                TEXT,
      conclusao_suporte   TEXT,
      categoria           TEXT,
      tickets_filhos      TEXT,
      urgencia            TEXT,
      cliente_org         TEXT,
      cliente_pessoa      TEXT,
      servico_1_nivel     TEXT,
      vencimento_em       TIMESTAMP,
      tipo_gerador_ultima_acao TEXT,
      tickets_pais        TEXT,
      tags                TEXT,
      justificativa       TEXT,
      qtd_acoes           INTEGER,
      fcr                 TEXT,
      -- Campos calculados (Power Query)
      agente              TEXT,
      situacao_ticket     TEXT,
      status_ticket       TEXT,
      status_movidesk     TEXT,
      status_vencimento   TEXT,
      tempo_vida_dias     REAL,
      ano_abertura        INTEGER,
      mes_abertura        INTEGER,
      semana_abertura     INTEGER,
      ano_resolvido       INTEGER,
      mes_resolvido       INTEGER,
      semana_resolvido    INTEGER,
      importado_em        TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS imports (
      id          SERIAL PRIMARY KEY,
      filename    TEXT,
      total_rows  INTEGER,
      imported_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS users (
      id          SERIAL PRIMARY KEY,
      username    VARCHAR(50) UNIQUE NOT NULL,
      password    VARCHAR(255) NOT NULL,
      name        VARCHAR(100) NOT NULL,
      role        VARCHAR(20) DEFAULT 'user',
      active      BOOLEAN DEFAULT true,
      created_at  TIMESTAMP DEFAULT NOW(),
      last_login  TIMESTAMP
    );
  `);

  console.log("✅ PostgreSQL: tabelas prontas");
}

export default pool;
