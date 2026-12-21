import { Router } from 'express';
import { createMatchController } from '../controllers/matchController.js';
import { createAuthenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  ballsQuerySchema,
  matchIdParamsSchema,
  simulateBodySchema,
} from '../validators/matchSchemas.js';

export function createMatchRouter(env, { simulatorService }) {
  const router = Router();
  const controller = createMatchController({ simulatorService });
  const authenticate = createAuthenticate(env);

  router.get('/', controller.listMatches);
  router.get('/:id', validate(matchIdParamsSchema, 'params'), controller.getMatch);
  router.get(
    '/:id/balls',
    validate(matchIdParamsSchema, 'params'),
    validate(ballsQuerySchema, 'query'),
    controller.getBallsSince,
  );
  router.get('/:id/history', validate(matchIdParamsSchema, 'params'), controller.getMatchHistory);

  router.post(
    '/:id/simulate',
    authenticate,
    requireRole('admin'),
    validate(matchIdParamsSchema, 'params'),
    validate(simulateBodySchema, 'body'),
    controller.simulate,
  );

  return router;
}
