/**
 * logger.js — Logger estruturado com Pino
 * Autor: Josimar Duarte do Nascimento
 *
 * - JSON em produção (compatível com Datadog, ELK, Grafana)
 * - Legível no dev (pino-pretty)
 * - Sanitiza campos sensíveis (password, token, authorization)
 */

import pino from "pino";

const IS_PROD = process.env.NODE_ENV === "production";
const LOG_LEVEL = process.env.LOG_LEVEL || (IS_PROD ? "info" : "debug");

// Campos que nunca devem aparecer nos logs
const REDACTED_PATHS = [
  "password",
  "senha",
  "token",
  "authorization",
  "x-api-key",
  "req.headers.authorization",
  "req.headers[\"x-api-key\"]",
];

const log = pino({
  level: LOG_LEVEL,

  // Sanitização de campos sensíveis
  redact: {
    paths: REDACTED_PATHS,
    censor: "[REDACTED]",
  },

  // Formato bonito no dev, JSON puro em prod
  transport: IS_PROD
    ? undefined
    : {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "dd/MM/yyyy HH:mm:ss",
          ignore: "pid,hostname",
          singleLine: false,
        },
      },

  // Serializers customizados
  serializers: {
    err: pino.stdSerializers.err,
    req: (req) => ({
      method: req.method,
      url: req.url,
      ip: req.ip || req.remoteAddress,
      userAgent: req.headers?.["user-agent"],
    }),
    res: (res) => ({
      statusCode: res.statusCode,
    }),
  },
});

export default log;
