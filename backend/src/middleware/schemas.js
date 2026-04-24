/**
 * schemas.js — Schemas Zod para validação de entrada
 */

import { z } from "zod";

export const chatSchema = z.object({
  message: z
    .string({ required_error: "message é obrigatório" })
    .min(1, "message não pode ser vazio")
    .max(1000, "message deve ter no máximo 1000 caracteres"),
  tickets: z
    .array(z.any())
    .max(200, "tickets deve ter no máximo 200 itens")
    .default([]),
});

export const analyzeSchema = z.object({
  tickets: z
    .array(z.any(), { required_error: "tickets é obrigatório" })
    .min(1, "tickets deve ter pelo menos 1 item")
    .max(200, "tickets deve ter no máximo 200 itens"),
  contexto: z
    .string()
    .max(500, "contexto deve ter no máximo 500 caracteres")
    .optional(),
});
