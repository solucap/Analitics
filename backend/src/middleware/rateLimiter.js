/**
 * rateLimiter.js — Rate limiting
 * Global: 100 req / 15 min por IP
 * IA:     10 req / 1 min por IP (endpoints /analyze e /chat)
 */

import rateLimit from "express-rate-limit";
import log from "../logger.js";

export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Muitas requisições. Tente novamente em 15 minutos." },
  handler: (req, res, next, options) => {
    log.warn({ ip: req.ip, url: req.url }, "Rate limit global atingido");
    res.status(options.statusCode).json(options.message);
  },
});

export const iaLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Limite de requisições IA atingido. Tente novamente em 1 minuto." },
  handler: (req, res, next, options) => {
    log.warn({ ip: req.ip, url: req.url, user: req.user?.username }, "Rate limit IA atingido");
    res.status(options.statusCode).json(options.message);
  },
});
