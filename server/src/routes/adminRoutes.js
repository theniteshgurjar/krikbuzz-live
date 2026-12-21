import { Router } from 'express';
import { getDbStatus } from '../config/db.js';
import { createAuthenticate, requireRole } from '../middleware/auth.js';
import { Match } from '../models/Match.js';

/**
 * Protected operational metrics endpoint (separate from exact GET /api/health contract).
 */
export function createAdminRouter(
  env,
  { scheduler = null, wsHub = null, aiWorker = null, matchId = 'demo' } = {},
) {
  const router = Router();
  const authenticate = createAuthenticate(env);

  router.get('/metrics', authenticate, requireRole('admin'), async (_req, res) => {
    const match = await Match.findOne({ matchId })
      .select('matchCycle fixtureCode lastSeq currentInnings currentOver lastBallAt')
      .lean();

    const mem = process.memoryUsage();
    const aiMetrics = aiWorker ? await aiWorker.getMetrics() : null;

    return res.status(200).json({
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      dbStatus: getDbStatus(),
      memoryMb: {
        rss: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
        heapUsed: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
      },
      match: match || null,
      simulator: scheduler ? scheduler.getStatus() : null,
      websocket: wsHub ? wsHub.getMetrics() : null,
      ai: aiMetrics,
    });
  });

  return router;
}
