import { EventEmitter } from 'node:events';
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
import { createEventBus } from '../src/websocket/eventBus.js';
import { createWebSocketHub } from '../src/websocket/hub.js';
import { clearTestDb, makeTestEnv, startTestDb, stopTestDb } from './helpers/testDb.js';

/**
 * In-process Redis Pub/Sub protocol double so two real HTTP+WS hub instances
 * can be verified end-to-end without requiring an external Redis daemon.
 */
function createMockPubSubBroker() {
  const emitter = new EventEmitter();
  function createClient() {
    const client = new EventEmitter();
    client.publish = async (channel, message) => {
      setImmediate(() => emitter.emit(channel, channel, message));
      return emitter.listenerCount(channel);
    };
    client.subscribe = async (channel) => {
      emitter.on(channel, (ch, msg) => client.emit('message', ch, msg));
    };
    client.quit = async () => {};
    return client;
  }
  return { createClient };
}

function openWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages = [];
    ws.on('message', (raw) => messages.push(JSON.parse(raw.toString())));
    ws.once('open', () => resolve({ ws, messages }));
    ws.once('error', reject);
  });
}

async function waitFor(fn, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error('Timed out waiting for cross-instance event');
}

describe('G1 Two-Instance WebSocket Hub Fan-Out via Pub/Sub EventBus', () => {
  const env = makeTestEnv();
  let serverA;
  let serverB;
  let portA;
  let portB;
  let hubA;
  let hubB;
  let busA;
  let busB;
  let simulatorA;

  beforeAll(async () => {
    await startTestDb([User, Team, Player, Match, Ball, MatchResult]);
    const broker = createMockPubSubBroker();

    busA = await createEventBus({
      instanceId: 'instance-A',
      pubClientOverride: broker.createClient(),
      subClientOverride: broker.createClient(),
    });
    busB = await createEventBus({
      instanceId: 'instance-B',
      pubClientOverride: broker.createClient(),
      subClientOverride: broker.createClient(),
    });

    await busA.subscribeMatch('demo');
    await busB.subscribeMatch('demo');

    // Only Instance A runs the authoritative simulator!
    simulatorA = createSimulatorService({
      onBallCommitted: async ({ ball }) => {
        await busA.publish(ball.matchId, serializeBall(ball));
      },
    });

    serverA = http.createServer(createApp(env, { simulatorService: simulatorA }));
    serverB = http.createServer(createApp(env, { simulatorService: simulatorA }));
    hubA = createWebSocketHub(serverA, { heartbeatMs: 60000 });
    hubB = createWebSocketHub(serverB, { heartbeatMs: 60000 });

    busA.onEvent((evt) => {
      if (evt.type === 'ball') hubA.publishBall(evt);
      else hubA.publishEvent(evt.matchId, evt);
    });
    busB.onEvent((evt) => {
      if (evt.type === 'ball') hubB.publishBall(evt);
      else hubB.publishEvent(evt.matchId, evt);
    });

    await new Promise((r) => serverA.listen(0, '127.0.0.1', r));
    await new Promise((r) => serverB.listen(0, '127.0.0.1', r));
    portA = serverA.address().port;
    portB = serverB.address().port;
  });

  beforeEach(async () => {
    await clearTestDb();
    await seedTeamsAndPlayers();
    await ensureDemoMatch('demo', { rng: createSeededRng(42) });
  });

  afterAll(async () => {
    await hubA.close();
    await hubB.close();
    await busA.close();
    await busB.close();
    await new Promise((r) => serverA.close(r));
    await new Promise((r) => serverB.close(r));
    await stopTestDb();
  });

  it('fans out committed balls and chat from Instance A to WS clients on BOTH A and B with zero dupes', async () => {
    const clientA = await openWs(`ws://127.0.0.1:${portA}/ws?matchId=demo`);
    const clientB = await openWs(`ws://127.0.0.1:${portB}/ws?matchId=demo`);

    await waitFor(
      () => hubA.getMetrics().activeConnections === 1 && hubB.getMetrics().activeConnections === 1,
    );

    await simulatorA.stepDelivery('demo', { forceOutcome: '4' });
    await simulatorA.stepDelivery('demo', { forceOutcome: '6' });
    await busA.publish('demo', {
      type: 'chat',
      matchId: 'demo',
      message: { id: 'm1', userName: 'Aarav', text: 'Cross-instance cheer!' },
    });

    await waitFor(() => clientA.messages.length === 3 && clientB.messages.length === 3);

    expect(clientA.messages.filter((m) => m.type === 'ball').map((m) => m.seq)).toEqual([1, 2]);
    expect(clientB.messages.filter((m) => m.type === 'ball').map((m) => m.seq)).toEqual([1, 2]);
    expect(clientB.messages.find((m) => m.type === 'chat').message.text).toBe('Cross-instance cheer!');

    // Wait a tick to ensure no self-echo duplicate arrives on Instance A
    await new Promise((r) => setTimeout(r, 40));
    expect(clientA.messages).toHaveLength(3);

    clientA.ws.close();
    clientB.ws.close();
  });
});
