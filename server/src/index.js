import http from 'node:http';
import { createAskMatchService } from './ai/askMatch.js';
import { createModerationService } from './ai/moderation.js';
import { createAiProvider } from './ai/provider.js';
import { createApp } from './app.js';
import { connectDb, disconnectDb, ensureIndexes } from './config/db.js';
import { loadEnv } from './config/env.js';
import { AiJob } from './models/AiJob.js';
import { Ball, syncBallRetentionIndex } from './models/Ball.js';
import { ChatMessage } from './models/ChatMessage.js';
import { Match } from './models/Match.js';
import { MatchResult } from './models/MatchResult.js';
import { Player } from './models/Player.js';
import { Prediction } from './models/Prediction.js';
import { Team } from './models/Team.js';
import { User } from './models/User.js';
import { getLeaderboard } from './services/leaderboardService.js';
import { serializeBall } from './services/matchSerializer.js';
import { seedAdminFromEnv } from './services/seedAdmin.js';
import {
  recoverUnsettledPredictions,
  settleOverPredictions,
  voidUnstartedInningsPredictions,
} from './services/settlementService.js';
import { createSimulatorScheduler } from './simulator/scheduler.js';
import {
  createSimulatorService,
  ensureDemoMatch,
  seedTeamsAndPlayers,
} from './simulator/simulatorService.js';
import { createChatRateLimiter } from './middleware/chatRateLimit.js';
import { createRedisSlidingWindowStore } from './middleware/redisChatRateLimit.js';
import { logger } from './utils/logger.js';
import { createEventBus } from './websocket/eventBus.js';
import { createWebSocketHub } from './websocket/hub.js';
import { createAiWorker } from './workers/aiWorker.js';

async function bootstrap() {
  const env = loadEnv();
  await connectDb(env.MONGODB_URI);
  await ensureIndexes([User, Team, Player, Match, Ball, MatchResult, Prediction, ChatMessage, AiJob]);
  const ttlInfo = await syncBallRetentionIndex(env.BALL_RETENTION_DAYS);
  logger.info(ttlInfo, 'Ball retention policy synced');
  await seedAdminFromEnv(env);
  await seedTeamsAndPlayers();
  await ensureDemoMatch(env.DEMO_MATCH_ID);
  await recoverUnsettledPredictions(env.DEMO_MATCH_ID);

  const eventBus = await createEventBus({ redisUrl: env.REDIS_URL });
  await eventBus.subscribeMatch(env.DEMO_MATCH_ID);

  const chatRateLimitStore =
    eventBus.mode === 'redis'
      ? createRedisSlidingWindowStore(eventBus.getRedisPublisher(), {
          maxRequests: 5,
          windowMs: 10000,
        })
      : createChatRateLimiter().store;

  const aiProvider = createAiProvider(env);
  const moderateMessage = createModerationService(aiProvider);
  const askMatch = createAskMatchService(aiProvider);

  let wsHub = null;
  eventBus.onEvent((event) => {
    if (!wsHub || !event) return;
    if (event.type === 'ball') {
      wsHub.publishBall(event);
    } else if (event.matchId) {
      wsHub.publishEvent(event.matchId, event);
    }
  });

  const aiWorker = createAiWorker({
    aiProvider,
    batchSize: env.AI_COMMENTARY_BATCH_SIZE,
    minCommentaryIntervalMs: env.AI_COMMENTARY_MIN_INTERVAL_MS,
    enabled: env.AI_COMMENTARY_ENABLED,
    onCommentaryReady: (matchId, evt) => {
      eventBus.publish(matchId, evt).catch((err) => {
        logger.error({ err, matchId }, 'Failed to publish commentary event');
      });
    },
    onSummaryReady: (matchId, evt) => {
      eventBus.publish(matchId, evt).catch((err) => {
        logger.error({ err, matchId }, 'Failed to publish innings summary event');
      });
    },
  });

  const simulatorService = createSimulatorService({
    onBallCommitted: async ({ ball, events, previousCycle }) => {
      const serialized = serializeBall(ball);
      // 1. Broadcast committed ball FIRST — never blocked by AI or settlement!
      await eventBus.publish(ball.matchId, serialized);
      // 2. Enqueue async AI commentary job (non-blocking).
      aiWorker.enqueueCommentary(serialized).catch((err) => {
        logger.error({ err, seq: ball.seq }, 'Failed to enqueue AI commentary job');
      });
      // 3. Enqueue AI innings summary (G2) when an innings ends.
      if (events?.inningsCompleted && events.completedInningsState) {
        aiWorker
          .enqueueInningsSummary({
            matchId: ball.matchId,
            matchCycle: previousCycle,
            inningsNumber: events.completedInningsNumber,
            inningsState: events.completedInningsState,
          })
          .catch((err) => {
            logger.error({ err, matchCycle: previousCycle }, 'Failed to enqueue innings summary');
          });
      }
      // 4. Settle completed over predictions idempotently.
      if (events?.overCompleted && events.completedOverInfo) {
        const { matchCycle, innings, over, incompleteOver } = events.completedOverInfo;
        try {
          const settled = await settleOverPredictions({
            matchId: ball.matchId,
            matchCycle,
            innings,
            over,
            incompleteOver,
          });
          let voidedFuture = 0;
          if (events.inningsCompleted) {
            voidedFuture = await voidUnstartedInningsPredictions({
              matchId: ball.matchId,
              matchCycle,
              innings,
            });
          }
          if (settled.outcomes?.length > 0) {
            await eventBus.publish(ball.matchId, {
              type: 'prediction_result',
              matchId: ball.matchId,
              outcomes: settled.outcomes,
            });
          }
          if (settled.settledCount > 0 || settled.voidedCount > 0 || voidedFuture > 0) {
            const lb = await getLeaderboard(ball.matchId);
            await eventBus.publish(ball.matchId, {
              type: 'leaderboard',
              matchId: ball.matchId,
              leaderboard: lb.leaderboard,
            });
          }
        } catch (err) {
          logger.error({ err, matchId: ball.matchId, matchCycle, innings, over }, 'Prediction settlement failed');
        }
      }
    },
  });
  const scheduler = createSimulatorScheduler({
    matchId: env.DEMO_MATCH_ID,
    intervalMs: env.SIMULATOR_INTERVAL_MS,
    simulatorService,
  });

  const adminDeps = {
    scheduler,
    wsHub: null,
    aiWorker,
    matchId: env.DEMO_MATCH_ID,
  };

  const app = createApp(env, {
    simulatorService,
    moderateMessage,
    askMatch,
    chatRateLimitStore,
    adminDeps,
    onChatBroadcast: (matchId, eventObj) => {
      eventBus.publish(matchId, eventObj).catch((err) => {
        logger.error({ err, matchId }, 'Failed to publish chat event');
      });
    },
  });
  const server = http.createServer(app);
  wsHub = createWebSocketHub(server);
  adminDeps.wsHub = wsHub;

  server.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV, aiProvider: aiProvider.providerName, eventBus: eventBus.mode },
      'Krikbuzz Live server listening',
    );
    if (env.SIMULATOR_ENABLED) {
      scheduler.start();
    }
    aiWorker.start();
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');

    await scheduler.stop();
    await aiWorker.stop();
    await wsHub.close();
    await eventBus.close();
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
