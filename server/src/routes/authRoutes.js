import { Router } from 'express';
import { createAuthController } from '../controllers/authController.js';
import { createAuthenticate } from '../middleware/auth.js';
import { createAuthRateLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, signupSchema } from '../validators/authSchemas.js';

export function createAuthRouter(env) {
  const router = Router();
  const controller = createAuthController(env);
  const authenticate = createAuthenticate(env);
  const authLimiter = createAuthRateLimiter(env);

  router.post('/signup', authLimiter, validate(signupSchema), controller.signup);
  router.post('/login', authLimiter, validate(loginSchema), controller.login);
  router.get('/me', authenticate, controller.me);

  return router;
}
