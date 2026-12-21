import http from 'node:http';
import { createApp } from './app.js';
import { connectDb, disconnectDb, ensureIndexes } from './config/db.js';
import { loadEnv } from './config/env.js';
import { Ball, syncBallRetentionIndex } from './models/Ball.js';
import { Match } from './models/Match.js';
import { MatchResult } from './models/MatchResult.js';
import { Player } from './models/Player.js';
import { Team } from './models/Team.js';
import { User } from './models/User.js';
import { serializeBall } from './services/matchSerializer.js';
import { seedAdminFromEnv } from './services/seedAdmin.js';
import { createSimulatorScheduler } from './simulator/scheduler.js';
import {
  createSimulatorService,
  ensureDemoMatch,
  seedTeamsAndPlayers,
} from './simulator/simulatorService.js';
import { logger } from './utils/logger.js';
import { createWebSocketHub } from './websocket/hub.js';

async function bootstrap() {
  const env = loadEnv();
  await connectDb(env.MONGODB_URI);
  await ensureIndexes([User, Team, Player, Match, Ball, MatchResult]);
  const ttlInfo = await syncBallRetentionIndex(env.BALL_RETENTION_DAYS);
  logger.info(ttlInfo, 'Ball retention policy synced');
  await seedAdminFromEnv(env);
  await seedTeamsAndPlayers();
  await ensureDemoMatch(env.DEMO_MATCH_ID);

  let wsHub = null;
  const simulatorService = createSimulatorService({
    onBallCommitted: async ({ ball }) => {
      if (wsHub) {
        wsHub.publishBall(serializeBall(ball));
      }
    },
  });
  const scheduler = createSimulatorScheduler({
    matchId: env.DEMO_MATCH_ID,
    intervalMs: env.SIMULATOR_INTERVAL_MS,
    simulatorService,
  });

  const app = createApp(env, { simulatorService });
  const server = http.createServer(app);
  wsHub = createWebSocketHub(server);

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Krikbuzz Live server listening');
    if (env.SIMULATOR_ENABLED) {
      scheduler.start();
    }
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');

    await scheduler.stop();
    await wsHub.close();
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
