/**
 * routes.predictive.js — Rotas de IA Preditiva
 */

import { Router } from "express";
import { generatePredictions } from "./predictive.js";
import log from "./logger.js";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const visao = req.query.view || "consultoria";
    const predictions = await generatePredictions(visao);

    res.json({
      predictions,
      count: predictions.length,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    log.error({ err }, "Erro ao gerar previsoes");
    res.status(500).json({
      error: "Erro ao gerar previsoes",
      predictions: [],
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;
