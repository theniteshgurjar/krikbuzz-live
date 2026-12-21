import http from 'node:http';
import { createApp } from './app.js';
import { connectDb, disconnectDb, ensureIndexes } from './config/db.js';
import { loadEnv } from './config/env.js';
import { User } from './models/User.js';
import { seedAdminFromEnv } from './services/seedAdmin.js';
import { logger } from './utils/logger.js';

async function bootstrap() {
  const env = loadEnv();
  await connectDb(env.MONGODB_URI);
  await ensureIndexes([User]);
  await seedAdminFromEnv(env);

  const app = createApp(env);
  const server = http.createServer(app);

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Krikbuzz Live server listening');
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');

    await new Promise((resolve) => {
      server.close(() => resolve());
      setTimeout(resolve, 10000).unref();
    });
    await disconnectDb();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Server failed to start');
  process.exit(1);
});
