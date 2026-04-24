/**
 * errorHandler.js — Middleware global de tratamento de erros
 *
 * - Loga erro completo com stack trace
 * - Retorna JSON padronizado com requestId
 * - Nunca vaza detalhes internos em produção
 */

import log from "../logger.js";

const IS_PROD = process.env.NODE_ENV === "production";

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  const requestId = req.requestId || req.id || "unknown";
  const status = err.status || err.statusCode || 500;

  log.error({
    err,
    requestId,
    method: req.method,
    url: req.url,
    user: req.user?.username || null,
    ip: req.ip,
  }, `Erro ${status}: ${err.message}`);

  res.status(status).json({
    error: IS_PROD && status === 500 ? "Erro interno do servidor" : err.message,
    requestId,
  });
}
