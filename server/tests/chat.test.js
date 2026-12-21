import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createInMemorySlidingWindowStore } from '../src/middleware/chatRateLimit.js';
import { Ball } from '../src/models/Ball.js';
import { ChatMessage } from '../src/models/ChatMessage.js';
import { Match } from '../src/models/Match.js';
import { MatchResult } from '../src/models/MatchResult.js';
import { Player } from '../src/models/Player.js';
import { Prediction } from '../src/models/Prediction.js';
import { Team } from '../src/models/Team.js';
import { User } from '../src/models/User.js';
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

describe('Real-Time Fan Chat & Rate Limiting (Phase 5)', () => {
  const env = makeTestEnv();
  let app;
  let broadcastEvents;
  let rateStore;
  let simulatorService;

  beforeAll(async () => {
    await startTestDb([User, Team, Player, Match, Ball, MatchResult, Prediction, ChatMessage]);
    simulatorService = createSimulatorService();
    broadcastEvents = [];
    rateStore = createInMemorySlidingWindowStore({ maxRequests: 5, windowMs: 10000 });
    app = createApp(env, {
      simulatorService,
      chatRateLimitStore: rateStore,
      onChatBroadcast: (matchId, evt) => broadcastEvents.push({ matchId, evt }),
    });
  });

  beforeEach(async () => {
    await clearTestDb();
    await rateStore.reset();
    broadcastEvents.length = 0;
    await seedTeamsAndPlayers();
    await ensureDemoMatch('demo', { rng: createSeededRng(42) });
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('persists approved chat message, broadcasts it, and serves chronological history', async () => {
    const { token } = await signupFan(app, 'chat1@test.com', 'Aarav');

    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'What a fantastic innings!' });

    expect(res.status).toBe(201);
    expect(res.body.message).toMatchObject({
      matchId: 'demo',
      userName: 'Aarav',
      text: 'What a fantastic innings!',
    });

    expect(broadcastEvents).toHaveLength(1);
    expect(broadcastEvents[0].evt.type).toBe('chat');
    expect(broadcastEvents[0].evt.message.text).toBe('What a fantastic innings!');

    const hist = await request(app).get('/api/matches/demo/chat');
    expect(hist.status).toBe(200);
    expect(hist.body.messages).toHaveLength(1);
  });

  it('requires authentication and rejects empty or oversized messages', async () => {
    const unauth = await request(app).post('/api/matches/demo/chat').send({ text: 'hi' });
    expect(unauth.status).toBe(401);

    const { token } = await signupFan(app, 'val@test.com', 'Val');

    const empty = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: '   ' });
    expect(empty.status).toBe(400);

    const tooLong = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'a'.repeat(301) });
    expect(tooLong.status).toBe(400);
  });

  it('enforces exact 5 messages per 10 seconds rate limit (6th returns HTTP 429)', async () => {
    const fan1 = await signupFan(app, 'spam@test.com', 'Spammer');
    const fan2 = await signupFan(app, 'other@test.com', 'Other Fan');

    for (let i = 1; i <= 5; i += 1) {
      const r = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fan1.token}`)
        .send({ text: `Cheer ${i}!` });
      expect(r.status).toBe(201);
      expect(r.headers['x-ratelimit-remaining']).toBe(String(5 - i));
    }

    // 6th message within 10s must return 429 with Retry-After!
    const sixth = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1.token}`)
      .send({ text: 'Cheer 6!' });
    expect(sixth.status).toBe(429);
    expect(sixth.body.code).toBe('CHAT_RATE_LIMITED');
    expect(Number(sixth.headers['retry-after'])).toBeGreaterThanOrEqual(1);

    // Another user has an independent window and must succeed!
    const otherRes = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan2.token}`)
      .send({ text: 'Go team!' });
    expect(otherRes.status).toBe(201);
  });

  it('blocks abusive content with HTTP 422 without persisting or broadcasting', async () => {
    const { token } = await signupFan(app, 'toxic@test.com', 'Toxic');

    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'You are such an idiot asshole' });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('MODERATION_BLOCKED');
    expect(broadcastEvents).toHaveLength(0);
    expect(await ChatMessage.countDocuments({ matchId: 'demo' })).toBe(0);
  });

  it('fails closed (HTTP 503) when the moderation provider throws an error', async () => {
    const failingMod = vi.fn().mockRejectedValue(new Error('LLM timeout'));
    const failApp = createApp(env, {
      simulatorService,
      moderateMessage: failingMod,
      onChatBroadcast: (matchId, evt) => broadcastEvents.push({ matchId, evt }),
    });

    const { token } = await signupFan(failApp, 'modfail@test.com', 'Fan');
    const res = await request(failApp)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Nice boundary!' });

    expect(res.status).toBe(503);
    expect(res.body.code).toBe('MODERATION_UNAVAILABLE');
    expect(broadcastEvents).toHaveLength(0);
    expect(await ChatMessage.countDocuments({ matchId: 'demo' })).toBe(0);
  });
});
