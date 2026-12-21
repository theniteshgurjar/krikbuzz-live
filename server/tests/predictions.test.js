import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Ball } from '../src/models/Ball.js';
import { Match } from '../src/models/Match.js';
import { MatchResult } from '../src/models/MatchResult.js';
import { Player } from '../src/models/Player.js';
import { Prediction } from '../src/models/Prediction.js';
import { Team } from '../src/models/Team.js';
import { User } from '../src/models/User.js';
import { scorePredictionBucket } from '../src/services/scoring.js';
import {
  recoverUnsettledPredictions,
  settleOverPredictions,
  voidUnstartedInningsPredictions,
} from '../src/services/settlementService.js';
import { createSeededRng } from '../src/simulator/engine.js';
import {
  createSimulatorService,
  ensureDemoMatch,
  seedTeamsAndPlayers,
} from '../src/simulator/simulatorService.js';
import { clearTestDb, makeTestEnv, startTestDb, stopTestDb } from './helpers/testDb.js';

async function signupFan(app, email, name) {
  const res = await request(app).post('/api/auth/signup').send({
    email,
    password: 'strongPassword123',
    name,
  });
  return res.body;
}

describe('Predictions, Atomic Locking, Settlement & Leaderboard (Phase 4)', () => {
  const env = makeTestEnv();
  let app;
  let simulatorService;

  beforeAll(async () => {
    await startTestDb([User, Team, Player, Match, Ball, MatchResult, Prediction]);
    simulatorService = createSimulatorService({
      onBallCommitted: async ({ ball, events }) => {
        if (events?.overCompleted && events.completedOverInfo) {
          await settleOverPredictions({
            matchId: ball.matchId,
            ...events.completedOverInfo,
          });
          if (events.inningsCompleted) {
            await voidUnstartedInningsPredictions({
              matchId: ball.matchId,
              matchCycle: events.completedOverInfo.matchCycle,
              innings: events.completedOverInfo.innings,
            });
          }
        }
      },
    });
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

  it('scores buckets accurately (10 exact, 3 adjacent, 0 non-adjacent)', () => {
    expect(scorePredictionBucket('0-5', 0)).toMatchObject({ actualBucket: '0-5', pointsAwarded: 10 });
    expect(scorePredictionBucket('0-5', 5)).toMatchObject({ actualBucket: '0-5', pointsAwarded: 10 });
    expect(scorePredictionBucket('0-5', 6)).toMatchObject({ actualBucket: '6-10', pointsAwarded: 3 });
    expect(scorePredictionBucket('0-5', 11)).toMatchObject({ actualBucket: '11+', pointsAwarded: 0 });
    expect(scorePredictionBucket('6-10', 4)).toMatchObject({ actualBucket: '0-5', pointsAwarded: 3 });
    expect(scorePredictionBucket('6-10', 10)).toMatchObject({ actualBucket: '6-10', pointsAwarded: 10 });
    expect(scorePredictionBucket('6-10', 14)).toMatchObject({ actualBucket: '11+', pointsAwarded: 3 });
    expect(scorePredictionBucket('11+', 3)).toMatchObject({ actualBucket: '0-5', pointsAwarded: 0 });
    expect(scorePredictionBucket('11+', 9)).toMatchObject({ actualBucket: '6-10', pointsAwarded: 3 });
    expect(scorePredictionBucket('11+', 18)).toMatchObject({ actualBucket: '11+', pointsAwarded: 10 });
  });

  it('accepts valid predictions, requires auth, and rejects invalid buckets', async () => {
    const unauth = await request(app)
      .post('/api/matches/demo/predictions')
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(unauth.status).toBe(401);

    const { token } = await signupFan(app, 'fan1@test.com', 'Fan One');

    const badBucket = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '10-15' });
    expect(badBucket.status).toBe(400);

    const valid = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(valid.status).toBe(201);
    expect(valid.body.prediction).toMatchObject({
      matchId: 'demo',
      matchCycle: 1,
      innings: 1,
      over: 1,
      bucket: '6-10',
      status: 'PENDING',
    });
  });

  it('prevents duplicate and concurrent duplicate predictions for the same user/over', async () => {
    const { token } = await signupFan(app, 'dup@test.com', 'Dup Fan');

    const results = await Promise.all([
      request(app)
        .post('/api/matches/demo/predictions')
        .set('Authorization', `Bearer ${token}`)
        .send({ innings: 1, over: 2, bucket: '0-5' }),
      request(app)
        .post('/api/matches/demo/predictions')
        .set('Authorization', `Bearer ${token}`)
        .send({ innings: 1, over: 2, bucket: '6-10' }),
      request(app)
        .post('/api/matches/demo/predictions')
        .set('Authorization', `Bearer ${token}`)
        .send({ innings: 1, over: 2, bucket: '11+' }),
    ]);

    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409]);

    const count = await Prediction.countDocuments({ matchId: 'demo', innings: 1, over: 2 });
    expect(count).toBe(1);
  });

  it('locks over on the VERY FIRST delivery attempt including wides and no-balls', async () => {
    const { token } = await signupFan(app, 'late@test.com', 'Late Fan');

    // Wide is NOT a legal ball, yet MUST lock over 1!
    await simulatorService.stepDelivery('demo', { forceOutcome: 'WD' });

    const late = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(late.status).toBe(409);
    expect(late.body.code).toBe('OVER_LOCKED');

    // Over 2 has NOT started yet, so it must still be open!
    const nextOver = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(nextOver.status).toBe(201);
  });

  it('handles prediction vs over-start concurrency atomically without write skew', async () => {
    const { token } = await signupFan(app, 'race@test.com', 'Race Fan');

    const [predRes] = await Promise.all([
      request(app)
        .post('/api/matches/demo/predictions')
        .set('Authorization', `Bearer ${token}`)
        .send({ innings: 1, over: 1, bucket: '6-10' }),
      simulatorService.stepDelivery('demo', { forceOutcome: '1' }),
    ]);

    expect([201, 409]).toContain(predRes.status);
    const savedCount = await Prediction.countDocuments({ innings: 1, over: 1 });
    expect(savedCount).toBe(predRes.status === 201 ? 1 : 0);
  });

  it('settles over including extras, builds leaderboard, and stays idempotent on retry', async () => {
    const f1 = await signupFan(app, 'f1@test.com', 'Exact Winner');
    const f2 = await signupFan(app, 'f2@test.com', 'Adjacent Fan');
    const f3 = await signupFan(app, 'f3@test.com', 'Wrong Fan');

    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${f1.token}`).send({ innings: 1, over: 1, bucket: '0-5' });
    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${f2.token}`).send({ innings: 1, over: 1, bucket: '6-10' });
    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${f3.token}`).send({ innings: 1, over: 1, bucket: '11+' });

    // Over 1 total: 1 wide + 1 no-ball + 1 + 1 + 0 + 0 + 0 + 0 = 4 runs (bucket "0-5", extras included!)
    await simulatorService.stepDelivery('demo', { forceOutcome: 'WD' });
    await simulatorService.stepDelivery('demo', { forceOutcome: 'NB' });
    await simulatorService.stepDelivery('demo', { forceOutcome: '1' });
    await simulatorService.stepDelivery('demo', { forceOutcome: '1' });
    await simulatorService.stepDelivery('demo', { forceOutcome: '0' });
    await simulatorService.stepDelivery('demo', { forceOutcome: '0' });
    await simulatorService.stepDelivery('demo', { forceOutcome: '0' });
    await simulatorService.stepDelivery('demo', { forceOutcome: '0' });

    // Re-running settlement must be a strict no-op (idempotent!)
    const retry = await settleOverPredictions({ matchId: 'demo', matchCycle: 1, innings: 1, over: 1 });
    expect(retry.settledCount).toBe(0);

    const lb = await request(app)
      .get('/api/matches/demo/leaderboard')
      .set('Authorization', `Bearer ${f2.token}`);
    expect(lb.status).toBe(200);
    expect(lb.body.leaderboard).toHaveLength(3);
    expect(lb.body.leaderboard[0]).toMatchObject({
      rank: 1,
      userName: 'Exact Winner',
      totalPoints: 10,
      correctPredictions: 1,
      accuracy: 100,
    });
    expect(lb.body.leaderboard[1]).toMatchObject({
      rank: 2,
      userName: 'Adjacent Fan',
      totalPoints: 3,
      adjacentPredictions: 1,
      accuracy: 0,
    });
    expect(lb.body.leaderboard[2]).toMatchObject({
      rank: 3,
      userName: 'Wrong Fan',
      totalPoints: 0,
      accuracy: 0,
    });
    expect(lb.body.currentUserRank.rank).toBe(2);

    // Check /predictions/me
    const myRes = await request(app)
      .get('/api/matches/demo/predictions/me')
      .set('Authorization', `Bearer ${f1.token}`);
    expect(myRes.status).toBe(200);
    expect(myRes.body.predictions[0]).toMatchObject({
      status: 'SETTLED',
      actualRuns: 4,
      actualBucket: '0-5',
      pointsAwarded: 10,
    });
  });

  it('voids incomplete final overs and unstarted future overs when innings ends early', async () => {
    const { token } = await signupFan(app, 'void@test.com', 'Void Fan');

    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${token}`).send({ innings: 1, over: 2, bucket: '6-10' });
    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${token}`).send({ innings: 1, over: 5, bucket: '0-5' });

    // Complete over 1 (6 dots) + lose 10 wickets in over 2 (partial over!)
    for (let i = 0; i < 6; i += 1) {
      await simulatorService.stepDelivery('demo', { forceOutcome: '0' });
    }
    // Note: team already lost 0 wickets, now lose 10 wickets across over 2 & 3 -> wait:
    // Actually 10 wickets across over 2 (6 balls) + over 3 (4 balls) -> over 2 is FULL (6 legal balls = 0 runs)!
    // Better test: take 6 wickets in over 1, then 4 wickets in over 2 so over 2 stops at 4 legal balls!
    for (let i = 0; i < 10; i += 1) {
      await simulatorService.stepDelivery('demo', { forceOutcome: 'W', rng: () => 0.2 });
    }

    const preds = await Prediction.find({ matchId: 'demo' }).sort({ over: 1 }).lean();
    // Over 2 was full (0 runs -> 0-5 -> adjacent 3 pts), over 5 was unstarted -> VOID!
    expect(preds[0].status).toBe('SETTLED');
    expect(preds[0].pointsAwarded).toBe(3);
    expect(preds[1].status).toBe('VOID');
    expect(preds[1].incompleteOver).toBe(true);
    expect(preds[1].pointsAwarded).toBe(0);

    // Explicitly verify partial over voiding (1..5 legal balls):
    const user2 = await signupFan(app, 'partial@test.com', 'Partial Fan');
    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${user2.token}`).send({ innings: 2, over: 1, bucket: '11+' });
    // Target is 1 (innings 1 scored 0), so a single FOUR wins chase on ball 1 of innings 2 over 1!
    await simulatorService.stepDelivery('demo', { forceOutcome: '4' });

    const partialPred = await Prediction.findOne({ userName: 'Partial Fan' }).lean();
    expect(partialPred.status).toBe('VOID');
    expect(partialPred.incompleteOver).toBe(true);
    expect(partialPred.pointsAwarded).toBe(0);
  });

  it('isolates matchCycles and rejects stale matchCycle submissions after rollover', async () => {
    const { token } = await signupFan(app, 'cycle@test.com', 'Cycle Fan');

    // Quick finish cycle 1 -> rolls to cycle 2
    await simulatorService.stepDelivery('demo', { forceOutcome: '6' });
    for (let i = 0; i < 10; i += 1) {
      await simulatorService.stepDelivery('demo', { forceOutcome: 'W', rng: () => 0.2 });
    }
    await simulatorService.stepDelivery('demo', { forceOutcome: '6' });
    await simulatorService.stepDelivery('demo', { forceOutcome: '4' });

    const stale = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '0-5', matchCycle: 1 });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('STALE_MATCH_CYCLE');

    const fresh = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '0-5', matchCycle: 2 });
    expect(fresh.status).toBe(201);
    expect(fresh.body.prediction.matchCycle).toBe(2);
  });

  it('recovers unsettled pending predictions on startup recovery', async () => {
    const { user } = await signupFan(app, 'rec@test.com', 'Recover Fan');
    await Prediction.create({
      userId: user.id,
      userName: user.name,
      matchId: 'demo',
      matchCycle: 1,
      innings: 1,
      over: 1,
      bucket: '0-5',
      status: 'PENDING',
    });

    // Advance match past over 1 without triggering settlement
    const rawSim = createSimulatorService();
    for (let i = 0; i < 6; i += 1) {
      await rawSim.stepDelivery('demo', { forceOutcome: '0' });
    }

    const res = await recoverUnsettledPredictions('demo');
    expect(res.settled).toBe(1);
    const updated = await Prediction.findOne({ userName: 'Recover Fan' }).lean();
    expect(updated.status).toBe('SETTLED');
    expect(updated.pointsAwarded).toBe(10);
  });
});
