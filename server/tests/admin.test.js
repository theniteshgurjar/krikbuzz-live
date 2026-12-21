import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Ball } from '../src/models/Ball.js';
import { Match } from '../src/models/Match.js';
import { MatchResult } from '../src/models/MatchResult.js';
import { Player } from '../src/models/Player.js';
import { Team } from '../src/models/Team.js';
import { User } from '../src/models/User.js';
import { seedAdminFromEnv } from '../src/services/seedAdmin.js';
import { createSeededRng } from '../src/simulator/engine.js';
import {
  createSimulatorService,
  ensureDemoMatch,
  seedTeamsAndPlayers,
} from '../src/simulator/simulatorService.js';
import { clearTestDb, makeTestEnv, startTestDb, stopTestDb } from './helpers/testDb.js';

describe('GET /api/admin/metrics (Observability RBAC)', () => {
  const env = makeTestEnv({
    ADMIN_EMAIL: 'admin@krikbuzz.test',
    ADMIN_PASSWORD: 'adminPassword123!',
    ADMIN_NAME: 'Match Admin',
  });
  let app;

  beforeAll(async () => {
    await startTestDb([User, Team, Player, Match, Ball, MatchResult]);
    const simulatorService = createSimulatorService();
    app = createApp(env, {
      simulatorService,
      adminDeps: {
        matchId: 'demo',
        scheduler: { getStatus: () => ({ running: true, totalTicks: 5 }) },
        wsHub: { getMetrics: () => ({ activeConnections: 12 }) },
        aiWorker: { getMetrics: async () => ({ provider: 'disabled', queueSize: 0 }) },
      },
    });
  });

  beforeEach(async () => {
    await clearTestDb();
    await seedAdminFromEnv(env);
    await seedTeamsAndPlayers();
    await ensureDemoMatch('demo', { rng: createSeededRng(42) });
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('rejects unauthenticated and fan access, and returns metrics to admin', async () => {
    const noAuth = await request(app).get('/api/admin/metrics');
    expect(noAuth.status).toBe(401);

    const fanRes = await request(app).post('/api/auth/signup').send({
      email: 'viewer@test.com',
      password: 'password123',
      name: 'Fan Viewer',
    });
    const fanMetrics = await request(app)
      .get('/api/admin/metrics')
      .set('Authorization', `Bearer ${fanRes.body.token}`);
    expect(fanMetrics.status).toBe(403);

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@krikbuzz.test',
      password: 'adminPassword123!',
    });
    const ok = await request(app)
      .get('/api/admin/metrics')
      .set('Authorization', `Bearer ${adminLogin.body.token}`);

    expect(ok.status).toBe(200);
    expect(ok.body.dbStatus).toBe('connected');
    expect(ok.body.websocket.activeConnections).toBe(12);
    expect(ok.body.simulator.running).toBe(true);
    expect(ok.body.ai.provider).toBe('disabled');
  });
});
