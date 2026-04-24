/**
 * auth.js — Autenticação com JWT + bcrypt
 * Autor: Josimar Duarte do Nascimento
 *
 * Endpoints: POST /auth/login, POST /auth/setup
 * Middleware: requireAuth (substitui requireApiKey)
 */

import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import pool from "../db.js";
import log from "./logger.js";

const router = Router();

const JWT_SECRET = process.env.JWT_SECRET || process.env.API_KEY || "solucap-default-secret";
const JWT_EXPIRES = process.env.JWT_EXPIRES || "8h";

// ============================================================
// MIDDLEWARE — verifica JWT no header Authorization
// ============================================================

export function requireAuth(req, res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    log.warn({ url: req.url, ip: req.ip }, "Acesso sem token JWT");
    return res.status(401).json({ error: "Token de acesso ausente", requestId: req.requestId });
  }

  try {
    const token = header.slice(7);
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      log.warn({ url: req.url, ip: req.ip }, "Token JWT expirado");
      return res.status(401).json({ error: "Sessão expirada. Faça login novamente.", requestId: req.requestId });
    }
    log.warn({ url: req.url, ip: req.ip, reason: err.message }, "Token JWT inválido");
    return res.status(403).json({ error: "Token inválido", requestId: req.requestId });
  }
}

// ============================================================
// POST /auth/login — login com usuario/senha
// ============================================================

router.post("/auth/login", async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: "Usuário e senha são obrigatórios" });
  }

  try {
    const result = await pool.query(
      "SELECT id, username, password, name, role, active FROM users WHERE username = $1",
      [username.toLowerCase().trim()]
    );

    const user = result.rows[0];

    if (!user || !user.active) {
      log.warn({ username, ip: req.ip }, "Login falhou: usuário não encontrado ou inativo");
      return res.status(401).json({ error: "Usuário ou senha inválidos" });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      log.warn({ username, ip: req.ip }, "Login falhou: senha incorreta");
      return res.status(401).json({ error: "Usuário ou senha inválidos" });
    }

    // Atualizar last_login
    await pool.query("UPDATE users SET last_login = NOW() WHERE id = $1", [user.id]);

    const token = jwt.sign(
      { id: user.id, username: user.username, name: user.name, role: user.role },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES }
    );

    log.info({ userId: user.id, username: user.username, name: user.name }, "Login bem-sucedido");

    res.json({
      token,
      user: { id: user.id, username: user.username, name: user.name, role: user.role },
    });
  } catch (err) {
    log.error({ err }, "Erro no login");
    res.status(500).json({ error: "Erro interno" });
  }
});

// ============================================================
// POST /auth/setup — cria usuario admin inicial (só funciona se não existir nenhum)
// ============================================================

router.post("/auth/setup", async (req, res) => {
  try {
    const count = await pool.query("SELECT COUNT(*) AS total FROM users");
    if (Number(count.rows[0].total) > 0) {
      return res.status(403).json({ error: "Setup já realizado. Use /auth/login." });
    }

    const { username, password, name } = req.body;

    if (!username || !password || !name) {
      return res.status(400).json({ error: "username, password e name são obrigatórios" });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: "Senha deve ter no mínimo 6 caracteres" });
    }

    const hash = await bcrypt.hash(password, 10);

    await pool.query(
      "INSERT INTO users (username, password, name, role) VALUES ($1, $2, $3, 'admin')",
      [username.toLowerCase().trim(), hash, name.trim()]
    );

    log.info({ username }, "Setup: admin criado");
    res.json({ message: `Admin "${username}" criado com sucesso. Faça login.` });
  } catch (err) {
    log.error({ err }, "Erro no setup");
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// GET /auth/me — retorna dados do usuario logado
// ============================================================

router.get("/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
