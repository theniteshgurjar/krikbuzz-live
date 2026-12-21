import { Router } from 'express';
import { createAiController } from '../controllers/aiController.js';
import { validate } from '../middleware/validate.js';
import { askQuestionSchema } from '../validators/aiSchemas.js';
import { matchIdParamsSchema } from '../validators/matchSchemas.js';

export function createAiRouter({ askMatch }) {
  const router = Router();
  const controller = createAiController({ askMatch });

  router.post(
    '/:id/ask',
    validate(matchIdParamsSchema, 'params'),
    validate(askQuestionSchema, 'body'),
    controller.ask,
  );

  return router;
}
