import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Ball, syncBallRetentionIndex } from '../src/models/Ball.js';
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

describe('Simulator Persistence, Recovery & Match API Contracts (Phase 2)', () => {
  const env = makeTestEnv({
    ADMIN_EMAIL: 'admin@krikbuzz.test',
    ADMIN_PASSWORD: 'adminPassword123!',
    ADMIN_NAME: 'Match Admin',
  });
  let app;
  let simulatorService;

  beforeAll(async () => {
    await startTestDb([User, Team, Player, Match, Ball, MatchResult]);
    simulatorService = createSimulatorService();
    app = createApp(env, { simulatorService });
  });

  beforeEach(async () => {
    await clearTestDb();
    await seedTeamsAndPlayers();
    await ensureDemoMatch('demo', { rng: createSeededRng(42) });
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('resumes an existing unfinished match instead of resetting seq or score', async () => {
    await simulatorService.stepDelivery('demo', { rng: createSeededRng(1) });
    await simulatorService.stepDelivery('demo', { rng: createSeededRng(2) });
    const before = await Match.findOne({ matchId: 'demo' }).lean();
    expect(before.lastSeq).toBe(2);

    const resumed = await ensureDemoMatch('demo', { rng: createSeededRng(99) });
    expect(resumed.lastSeq).toBe(2);
    expect(resumed.matchCycle).toBe(before.matchCycle);
  });

  it('serves GET /api/matches with demo match and full scorecard via GET /api/matches/demo', async () => {
    await simulatorService.stepDelivery('demo', { forceOutcome: '4' });
    await simulatorService.stepDelivery('demo', { forceOutcome: '1' });

    const listRes = await request(app).get('/api/matches');
    expect(listRes.status).toBe(200);
    expect(listRes.body.matches).toHaveLength(1);
    expect(listRes.body.matches[0].id).toBe('demo');
    expect(listRes.body.matches[0].isSimulated).toBe(true);
    expect(listRes.body.matches[0].score.runs).toBe(5);
    expect(listRes.body.matches[0].score.overs).toBe('0.2');

    const detailRes = await request(app).get('/api/matches/demo');
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.match.innings).toHaveLength(1);
    expect(detailRes.body.match.innings[0].batting).toHaveLength(11);
    expect(detailRes.body.match.recentBalls).toHaveLength(2);
  });

  it('serves GET /api/matches/:id/balls?since=<seq> in ascending order without truncation', async () => {
    for (let i = 0; i < 15; i += 1) {
      await simulatorService.stepDelivery('demo', { rng: createSeededRng(100 + i) });
    }

    const allRes = await request(app).get('/api/matches/demo/balls?since=0');
    expect(allRes.status).toBe(200);
    expect(allRes.body.balls).toHaveLength(15);
    expect(allRes.body.balls.map((b) => b.seq)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);

    const replayRes = await request(app).get('/api/matches/demo/balls?since=10');
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.balls.map((b) => b.seq)).toEqual([11, 12, 13, 14, 15]);
    expect(replayRes.body.balls[0].type).toBe('ball');

    const badRes = await request(app).get('/api/matches/demo/balls?since=-1');
    expect(badRes.status).toBe(400);
    const badTextRes = await request(app).get('/api/matches/demo/balls?since=abc');
    expect(badTextRes.status).toBe(400);
  });

  it('enforces admin-only RBAC on POST /api/matches/:id/simulate and shares simulator lock', async () => {
    await seedAdminFromEnv(env);
    const fanSignup = await request(app).post('/api/auth/signup').send({
      email: 'fan@test.com',
      password: 'password123',
      name: 'Fan',
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@krikbuzz.test',
      password: 'adminPassword123!',
    });

    const noAuth = await request(app).post('/api/matches/demo/simulate');
    expect(noAuth.status).toBe(401);

    const fanTry = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanSignup.body.token}`);
    expect(fanTry.status).toBe(403);

    // Concurrent admin simulate + direct simulator ticks serialize without seq collisions!
    const [r1, r2, r3] = await Promise.all([
      request(app)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${adminLogin.body.token}`)
        .send({ count: 1 }),
      simulatorService.stepDelivery('demo', { rng: createSeededRng(1) }),
      simulatorService.stepDelivery('demo', { rng: createSeededRng(2) }),
    ]);

    expect(r1.status).toBe(200);
    const seqs = [r1.body.ball.seq, r2.ball.seq, r3.ball.seq].sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3]);

    const totalBalls = await Ball.countDocuments({ matchId: 'demo' });
    expect(totalBalls).toBe(3);
  });

  it('archives MatchResult and keeps seq monotonic across match rollover in MongoDB', async () => {
    // Drive a quick 1-over-ish win via forceOutcome
    await simulatorService.stepDelivery('demo', { forceOutcome: '6' });
    for (let i = 0; i < 10; i += 1) {
      await simulatorService.stepDelivery('demo', { forceOutcome: 'W', rng: () => 0.2 });
    }
    await simulatorService.stepDelivery('demo', { forceOutcome: '6' });
    await simulatorService.stepDelivery('demo', { forceOutcome: '4' });

    const historyRes = await request(app).get('/api/matches/demo/history');
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.results).toHaveLength(1);
    expect(historyRes.body.results[0].matchCycle).toBe(1);
    expect(historyRes.body.results[0].endSeq).toBe(13);

    const matchAfter = await Match.findOne({ matchId: 'demo' }).lean();
    expect(matchAfter.matchCycle).toBe(2);
    expect(matchAfter.lastSeq).toBe(13);
    expect(matchAfter.fixtureCode).toBe('ENG-RSA');
  });

  it('measures real stored BSON size of Ball documents for Atlas storage planning', async () => {
    for (let i = 0; i < 50; i += 1) {
      await simulatorService.stepDelivery('demo', { rng: createSeededRng(900 + i) });
    }
    const stats = await mongoose.connection.db.command({ collStats: Ball.collection.collectionName });
    expect(stats.avgObjSize).toBeGreaterThan(0);
    // Keep lean ball docs well under 800 bytes average
    expect(stats.avgObjSize).toBeLessThan(800);
    console.log(
      `[STORAGE CHECK] avgObjSize=${stats.avgObjSize} B, storagePerIndex=${stats.totalIndexSize} B (for ${stats.count} docs)`,
    );
  });

  it('syncs and updates the rolling Ball TTL index cleanly', async () => {
    const r3 = await syncBallRetentionIndex(3);
    expect(r3).toEqual({ enabled: true, retentionDays: 3, expireAfterSeconds: 259200 });

    const r7 = await syncBallRetentionIndex(7);
    expect(r7.expireAfterSeconds).toBe(604800);

    const r0 = await syncBallRetentionIndex(0);
    expect(r0).toEqual({ enabled: false, retentionDays: 0 });
  });
});
