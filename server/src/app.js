import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createAiRouter } from './routes/aiRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createChatRouter } from './routes/chatRoutes.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createMatchRouter } from './routes/matchRoutes.js';
import { createPredictionRouter } from './routes/predictionRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_DIST_DIR = path.resolve(__dirname, '../../client/dist');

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
    adminDeps = null,
    mountExtraRoutes,
  } = {},
) {
  const app = express();

  // Trust reverse proxy headers (required for accurate IP rate limiting in production).
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          manifestSrc: ["'self'"],
          workerSrc: ["'self'"],
          connectSrc: ["'self'", 'ws:', 'wss:'],
        },
      },
    }),
  );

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
  if (adminDeps) {
    app.use('/api/admin', createAdminRouter(env, adminDeps));
  }

  if (typeof mountExtraRoutes === 'function') {
    mountExtraRoutes(app);
  }

  // Same-origin production SPA serving (REST /api/* + WS /ws + React build on one origin).
  const indexHtmlPath = path.join(CLIENT_DIST_DIR, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    app.use(express.static(CLIENT_DIST_DIR));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path === '/api' || req.path.startsWith('/ws')) {
        return next();
      }
      return res.sendFile(indexHtmlPath);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
