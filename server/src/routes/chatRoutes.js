import { Router } from 'express';
import { createChatController } from '../controllers/chatController.js';
import { createAuthenticate } from '../middleware/auth.js';
import { createChatRateLimiter } from '../middleware/chatRateLimit.js';
import { validate } from '../middleware/validate.js';
import { chatHistoryQuerySchema, createChatSchema } from '../validators/chatSchemas.js';
import { matchIdParamsSchema } from '../validators/matchSchemas.js';

export function createChatRouter(
  env,
  { moderateMessage = null, onChatBroadcast = null, rateLimitStore = null } = {},
) {
  const router = Router();
  const controller = createChatController({ moderateMessage, onChatBroadcast });
  const authenticate = createAuthenticate(env);
  const chatRateLimiter = createChatRateLimiter({
    maxRequests: 5,
    windowMs: 10000,
    store: rateLimitStore,
  });

  router.get(
    '/:id/chat',
    validate(matchIdParamsSchema, 'params'),
    validate(chatHistoryQuerySchema, 'query'),
    controller.getHistory,
  );

  // Order matters: auth -> validate -> rate limit -> moderation -> persist -> broadcast!
  router.post(
    '/:id/chat',
    authenticate,
    validate(matchIdParamsSchema, 'params'),
    validate(createChatSchema, 'body'),
    chatRateLimiter,
    controller.postMessage,
  );

  return router;
}
