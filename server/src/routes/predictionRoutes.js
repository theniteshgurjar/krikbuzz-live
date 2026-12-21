import { Router } from 'express';
import { createPredictionController } from '../controllers/predictionController.js';
import { createAuthenticate, createOptionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { matchIdParamsSchema } from '../validators/matchSchemas.js';
import { createPredictionSchema } from '../validators/predictionSchemas.js';

export function createPredictionRouter(env) {
  const router = Router();
  const controller = createPredictionController();
  const authenticate = createAuthenticate(env);
  const optionalAuth = createOptionalAuth(env);

  router.post(
    '/:id/predictions',
    authenticate,
    validate(matchIdParamsSchema, 'params'),
    validate(createPredictionSchema, 'body'),
    controller.createPrediction,
  );

  router.get(
    '/:id/predictions/me',
    authenticate,
    validate(matchIdParamsSchema, 'params'),
    controller.myPredictions,
  );

  router.get(
    '/:id/leaderboard',
    optionalAuth,
    validate(matchIdParamsSchema, 'params'),
    controller.leaderboard,
  );

  return router;
}
