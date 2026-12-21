import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { Ball } from '../src/models/Ball.js';
import { Match } from '../src/models/Match.js';
import { MatchResult } from '../src/models/MatchResult.js';
import { Player } from '../src/models/Player.js';
import { Team } from '../src/models/Team.js';
import { User } from '../src/models/User.js';
import { serializeBall } from '../src/services/matchSerializer.js';
import { createSeededRng } from '../src/simulator/engine.js';
import {
  createSimulatorService,
  ensureDemoMatch,
  seedTeamsAndPlayers,
} from '../src/simulator/simulatorService.js';
import { createWebSocketHub } from '../src/websocket/hub.js';
import { clearTestDb, makeTestEnv, startTestDb, stopTestDb } from './helpers/testDb.js';

function openWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages = [];
    ws.on('message', (raw) => {
      messages.push(JSON.parse(raw.toString()));
    });
    ws.once('open', () => resolve({ ws, messages }));
    ws.once('error', reject);
  });
}

function waitForClose(ws) {
  return new Promise((resolve) => {
    ws.once('close', (code, reason) => resolve({ code, reason: reason.toString() }));
  });
}

async function waitFor(predicate, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error('Timed out waiting for condition');
}

describe('Native WebSocket Hub, Replay & 50-Client Fan-Out (Phase 3)', () => {
  const env = makeTestEnv();
  let server;
  let port;
  let wsHub;
  let simulatorService;
  let onReplayHook = null;

  beforeAll(async () => {
    await startTestDb([User, Team, Player, Match, Ball, MatchResult]);
    simulatorService = createSimulatorService({
      onBallCommitted: async ({ ball }) => {
        if (wsHub) wsHub.publishBall(serializeBall(ball));
      },
    });
    const app = createApp(env, { simulatorService });
    server = http.createServer(app);
    wsHub = createWebSocketHub(server, {
      heartbeatMs: 60000,
      onReplayQuery: async (info) => {
        if (typeof onReplayHook === 'function') {
          await onReplayHook(info);
        }
      },
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
  });

  beforeEach(async () => {
    onReplayHook = null;
    await clearTestDb();
    await seedTeamsAndPlayers();
    await ensureDemoMatch('demo', { rng: createSeededRng(42) });
    await ensureDemoMatch('other', { rng: createSeededRng(99) });
  });

  afterAll(async () => {
    await wsHub.close();
    await new Promise((resolve) => server.close(resolve));
    await stopTestDb();
  });

  it('rejects malformed query parameters and unknown matchId cleanly', async () => {
    const missingMatch = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const r1 = await waitForClose(missingMatch);
    expect(r1.code).toBe(1008);

    const badSince = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=notnum`);
    const r2 = await waitForClose(badSince);
    expect(r2.code).toBe(1008);

    const unknownMatch = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=nope&since=0`);
    const r3 = await waitForClose(unknownMatch);
    expect(r3.code).toBe(1008);
  });

  it('broadcasts live deliveries to subscribers and isolates match rooms', async () => {
    const demoClient = await openWs(`ws://127.0.0.1:${port}/ws?matchId=demo`);
    const otherClient = await openWs(`ws://127.0.0.1:${port}/ws?matchId=other`);

    await waitFor(() => wsHub.getMetrics().activeConnections === 2);

    await simulatorService.stepDelivery('demo', { forceOutcome: '4' });
    await simulatorService.stepDelivery('demo', { forceOutcome: '6' });
    await simulatorService.stepDelivery('other', { forceOutcome: '1' });

    await waitFor(() => demoClient.messages.length === 2 && otherClient.messages.length === 1);

    expect(demoClient.messages.map((m) => m.seq)).toEqual([1, 2]);
    expect(demoClient.messages[0].type).toBe('ball');
    expect(demoClient.messages[0].matchId).toBe('demo');
    expect(otherClient.messages.map((m) => m.matchId)).toEqual(['other']);
    expect(otherClient.messages.map((m) => m.seq)).toEqual([1]);

    demoClient.ws.close();
    otherClient.ws.close();
    await waitFor(() => wsHub.getMetrics().activeConnections === 0);
  });

  it('replays missed balls in ascending order BEFORE live deliveries with ZERO gaps or duplicates', async () => {
    // Seed 5 initial balls (seq 1..5)
    for (let i = 0; i < 5; i += 1) {
      await simulatorService.stepDelivery('demo', { rng: createSeededRng(10 + i) });
    }

    // Force balls 6 and 7 to commit right WHILE the reconnecting client is mid-replay!
    let injected = false;
    onReplayHook = async () => {
      if (!injected) {
        injected = true;
        await simulatorService.stepDelivery('demo', { forceOutcome: '4' }); // seq 6
        await simulatorService.stepDelivery('demo', { forceOutcome: '6' }); // seq 7
      }
    };

    const reconnecting = await openWs(`ws://127.0.0.1:${port}/ws?matchId=demo&since=2`);
    await waitFor(() => reconnecting.messages.length >= 5);

    // Send one more live ball after replay completes (seq 8)
    await simulatorService.stepDelivery('demo', { forceOutcome: '1' });
    await waitFor(() => reconnecting.messages.length === 6);

    const seqs = reconnecting.messages.map((m) => m.seq);
    expect(seqs).toEqual([3, 4, 5, 6, 7, 8]);
    // Verify strictly no duplicates
    expect(new Set(seqs).size).toBe(6);

    reconnecting.ws.close();
  });

  it('delivers every ball to 50 concurrent WebSocket clients well within 1 second (local test)', async () => {
    const clientCount = 50;
    const clients = await Promise.all(
      Array.from({ length: clientCount }, () =>
        openWs(`ws://127.0.0.1:${port}/ws?matchId=demo`),
      ),
    );
    await waitFor(() => wsHub.getMetrics().activeConnections === clientCount);

    const deliveries = 5;
    let maxLatencyMs = 0;
    for (let i = 0; i < deliveries; i += 1) {
      const committedAt = Date.now();
      const expectedSeq = i + 1;
      await simulatorService.stepDelivery('demo', { rng: createSeededRng(500 + i) });
      await waitFor(() => clients.every((c) => c.messages.length >= expectedSeq));
      const latency = Date.now() - committedAt;
      maxLatencyMs = Math.max(maxLatencyMs, latency);
    }

    for (const c of clients) {
      expect(c.messages.map((m) => m.seq)).toEqual([1, 2, 3, 4, 5]);
      c.ws.close();
    }

    expect(maxLatencyMs).toBeLessThan(1000);
    console.log(`[WS 50-CLIENT LOCAL] deliveries=${deliveries}, maxCommitToAll50Ms=${maxLatencyMs}ms`);
    await waitFor(() => wsHub.getMetrics().activeConnections === 0);
  });

  it('handles client ping/pong messages cleanly', async () => {
    const client = await openWs(`ws://127.0.0.1:${port}/ws?matchId=demo`);
    client.ws.send(JSON.stringify({ type: 'ping' }));
    await waitFor(() => client.messages.some((m) => m.type === 'pong'));
    client.ws.close();
  });
});
