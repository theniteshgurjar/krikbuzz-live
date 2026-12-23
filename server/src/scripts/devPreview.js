/**
 * Zero-setup localhost preview runner using an ephemeral in-memory MongoDB replica set.
 * Runs the exact real server + WebSocket hub + 2.5s simulator + React SPA on http://localhost:5000.
 *
 * Usage: npm --workspace server run preview
 * Press Ctrl+C to stop. (Production always uses `npm start` with a persistent MONGODB_URI.)
 */
import crypto from 'node:crypto';
import http from 'node:http';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createAskMatchService } from '../ai/askMatch.js';
import { createModerationService } from '../ai/moderation.js';
import { createAiProvider } from '../ai/provider.js';
import { createApp } from '../app.js';
import { connectDb, disconnectDb, ensureIndexes } from '../config/db.js';
import { AiJob } from '../models/AiJob.js';
import { Ball, syncBallRetentionIndex } from '../models/Ball.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { Match } from '../models/Match.js';
import { MatchResult } from '../models/MatchResult.js';
import { Player } from '../models/Player.js';
import { Prediction } from '../models/Prediction.js';
import { Team } from '../models/Team.js';
import { User } from '../models/User.js';
import { getLeaderboard } from '../services/leaderboardService.js';
import { serializeBall } from '../services/matchSerializer.js';
import { seedAdminFromEnv } from '../services/seedAdmin.js';
import {
  recoverUnsettledPredictions,
  settleOverPredictions,
  voidUnstartedInningsPredictions,
} from '../services/settlementService.js';
import { createSimulatorScheduler } from '../simulator/scheduler.js';
import {
  createSimulatorService,
  ensureDemoMatch,
  seedTeamsAndPlayers,
} from '../simulator/simulatorService.js';
import { createWebSocketHub } from '../websocket/hub.js';
import { createAiWorker } from '../workers/aiWorker.js';

async function main() {
  const port = Number(process.env.PORT || 5000);
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@local.preview';
  const adminPassword = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');

  console.log('Starting ephemeral MongoDB replica set for local preview...');
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ launchTimeout: 45000 }],
  });

  const env = Object.freeze({
    NODE_ENV: 'development',
    PORT: port,
    LOG_LEVEL: 'info',
    CLIENT_ORIGIN: `http://localhost:${port}`,
    corsOrigins: [`http://localhost:${port}`],
    MONGODB_URI: replSet.getUri(),
    JWT_SECRET: crypto.randomBytes(32).toString('hex'),
    JWT_EXPIRES_IN: '7d',
    BCRYPT_SALT_ROUNDS: 8,
    AUTH_RATE_LIMIT_WINDOW_MS: 900000,
    AUTH_RATE_LIMIT_MAX: 100,
    ADMIN_EMAIL: adminEmail,
    ADMIN_PASSWORD: adminPassword,
    ADMIN_NAME: 'Preview Admin',
    SIMULATOR_ENABLED: true,
    SIMULATOR_INTERVAL_MS: 2500,
    DEMO_MATCH_ID: 'demo',
    BALL_RETENTION_DAYS: 3,
    AI_PROVIDER: process.env.AI_PROVIDER || 'disabled',
    AI_API_KEY: process.env.AI_API_KEY || undefined,
    AI_MODEL: process.env.AI_MODEL || undefined,
    AI_TIMEOUT_MS: 8000,
    AI_COMMENTARY_BATCH_SIZE: 5,
    AI_COMMENTARY_ENABLED: true,
  });

  await connectDb(env.MONGODB_URI);
  await ensureIndexes([User, Team, Player, Match, Ball, MatchResult, Prediction, ChatMessage, AiJob]);
  await syncBallRetentionIndex(env.BALL_RETENTION_DAYS);
  await seedAdminFromEnv(env);
  await seedTeamsAndPlayers();
  await ensureDemoMatch(env.DEMO_MATCH_ID);
  await recoverUnsettledPredictions(env.DEMO_MATCH_ID);

  const aiProvider = createAiProvider(env);
  const moderateMessage = createModerationService(aiProvider);
  const askMatch = createAskMatchService(aiProvider);

  let wsHub = null;
  const aiWorker = createAiWorker({
    aiProvider,
    batchSize: env.AI_COMMENTARY_BATCH_SIZE,
    enabled: env.AI_COMMENTARY_ENABLED,
    onCommentaryReady: (matchId, evt) => wsHub?.publishEvent(matchId, evt),
    onSummaryReady: (matchId, evt) => wsHub?.publishEvent(matchId, evt),
  });

  const simulatorService = createSimulatorService({
    onBallCommitted: async ({ ball, events, previousCycle }) => {
      const serialized = serializeBall(ball);
      wsHub?.publishBall(serialized);
      aiWorker.enqueueCommentary(serialized).catch(() => {});
      if (events?.inningsCompleted && events.completedInningsState) {
        aiWorker
          .enqueueInningsSummary({
            matchId: ball.matchId,
            matchCycle: previousCycle,
            inningsNumber: events.completedInningsNumber,
            inningsState: events.completedInningsState,
          })
          .catch(() => {});
      }
      if (events?.overCompleted && events.completedOverInfo) {
        const { matchCycle, innings, over, incompleteOver } = events.completedOverInfo;
        const settled = await settleOverPredictions({
          matchId: ball.matchId,
          matchCycle,
          innings,
          over,
          incompleteOver,
        });
        let voided = 0;
        if (events.inningsCompleted) {
          voided = await voidUnstartedInningsPredictions({ matchId: ball.matchId, matchCycle, innings });
        }
        if (settled.outcomes?.length > 0) {
          wsHub?.publishEvent(ball.matchId, {
            type: 'prediction_result',
            matchId: ball.matchId,
            outcomes: settled.outcomes,
          });
        }
        if (settled.settledCount > 0 || settled.voidedCount > 0 || voided > 0) {
          const lb = await getLeaderboard(ball.matchId);
          wsHub?.publishEvent(ball.matchId, { type: 'leaderboard', matchId: ball.matchId, leaderboard: lb.leaderboard });
        }
      }
    },
  });

  const scheduler = createSimulatorScheduler({
    matchId: env.DEMO_MATCH_ID,
    intervalMs: env.SIMULATOR_INTERVAL_MS,
    simulatorService,
  });

  const adminDeps = { scheduler, wsHub: null, aiWorker, matchId: env.DEMO_MATCH_ID };
  const app = createApp(env, {
    simulatorService,
    moderateMessage,
    askMatch,
    adminDeps,
    onChatBroadcast: (matchId, evt) => wsHub?.publishEvent(matchId, evt),
  });

  const server = http.createServer(app);
  wsHub = createWebSocketHub(server);
  adminDeps.wsHub = wsHub;

  server.listen(port, '127.0.0.1', () => {
    scheduler.start();
    aiWorker.start();
    console.log('\n======================================================');
    console.log(`  Krikbuzz Live is running at: http://localhost:${port}`);
    console.log(`  Ephemeral Admin Login: ${adminEmail} / ${adminPassword}`);
    console.log(`  AI Provider Mode: ${aiProvider.providerName}`);
    console.log('======================================================\n');
  });

  const shutdown = async () => {
    await scheduler.stop();
    await aiWorker.stop();
    await wsHub.close();
    await new Promise((r) => server.close(r));
    await disconnectDb();
    await replSet.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Preview server failed:', err);
  process.exit(1);
});
