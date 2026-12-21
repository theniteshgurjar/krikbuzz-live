import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAiRouter } from './routes/aiRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createChatRouter } from './routes/chatRoutes.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createMatchRouter } from './routes/matchRoutes.js';
import { createPredictionRouter } from './routes/predictionRoutes.js';

/**
 * Builds the Express application without opening a port (reusable for Supertest).
 */
export function createApp(
  env,
  {
    simulatorService = null,
    moderateMessage = null,
    onChatBroadcast = null,
    chatRateLimitStore = null,
    askMatch = null,
    mountExtraRoutes,
  } = {},
) {
  const app = express();

  // Trust reverse proxy headers (required for accurate IP rate limiting in production).
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.disable('x-powered-by');
  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin / non-browser requests (curl, automated test runners)
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: false,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use(express.json({ limit: '64kb' }));

  // Mandatory API routes
  app.use('/api/health', createHealthRouter());
  app.use('/api/auth', createAuthRouter(env));
  if (simulatorService) {
    app.use('/api/matches', createMatchRouter(env, { simulatorService }));
    app.use('/api/matches', createPredictionRouter(env));
    app.use(
      '/api/matches',
      createChatRouter(env, {
        moderateMessage,
        onChatBroadcast,
        rateLimitStore: chatRateLimitStore,
      }),
    );
  }
  if (typeof askMatch === 'function') {
    app.use('/api/matches', createAiRouter({ askMatch }));
  }

  if (typeof mountExtraRoutes === 'function') {
    mountExtraRoutes(app);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
