/**
 * validate.js — Middleware de validação com Zod
 * Uso: app.post("/rota", validate(schema), handler)
 */

import log from "../logger.js";

export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const errors = result.error.issues.map((i) => ({
        campo: i.path.join("."),
        mensagem: i.message,
      }));

      log.warn({ url: req.url, errors, user: req.user?.username }, "Validação falhou");

      return res.status(400).json({
        error: "Dados inválidos",
        details: errors,
        requestId: req.requestId,
      });
    }

    req.body = result.data;
    next();
  };
}
