/**
 * httpLogger.js — Middleware de log HTTP com Pino
 *
 * - Gera requestId único por requisição
 * - Loga método, rota, status, tempo de resposta, IP, usuário
 * - Injeta requestId no header da resposta (X-Request-Id)
 * - Sanitiza dados sensíveis automaticamente via Pino
 */

import crypto from "node:crypto";
import pinoHttp from "pino-http";
import log from "../logger.js";

export function generateRequestId() {
  return crypto.randomUUID();
}

export const httpLogger = pinoHttp({
  logger: log,

  genReqId: (req) => {
    const id = req.headers["x-request-id"] || generateRequestId();
    req.id = id;
    return id;
  },

  // Mensagem de log customizada
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },

  customSuccessMessage: (req, res, responseTime) => {
    return `${req.method} ${req.url} ${res.statusCode} ${Math.round(responseTime)}ms`;
  },

  customErrorMessage: (req, res, err) => {
    return `${req.method} ${req.url} ${res.statusCode} — ${err.message}`;
  },

  // Dados extras no log
  customProps: (req) => ({
    requestId: req.id,
    user: req.user?.username || null,
  }),

  // Não logar health check para evitar poluição
  autoLogging: {
    ignore: (req) => req.url === "/health",
  },

  // Serializers: sanitiza headers sensíveis
  serializers: {
    req: (req) => ({
      method: req.method,
      url: req.url,
      query: req.query,
      remoteAddress: req.remoteAddress,
    }),
    res: (res) => ({
      statusCode: res.statusCode,
    }),
  },
});

/**
 * Middleware que injeta requestId no header da resposta
 * e disponibiliza req.requestId para uso nos handlers
 */
export function requestId(req, res, next) {
  const id = req.headers["x-request-id"] || generateRequestId();
  req.requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
}
