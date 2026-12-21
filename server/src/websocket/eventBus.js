import crypto from 'node:crypto';
import Redis from 'ioredis';
import { logger } from '../utils/logger.js';

const CHANNEL_PREFIX = 'krikbuzz:events:';

/**
 * Cross-instance event bus abstraction for horizontal WebSocket hub scaling (G1).
 *
 * - Single-instance mode (no REDIS_URL): delivers straight to local handler.
 * - Multi-instance mode (REDIS_URL set): publishes committed events over Redis Pub/Sub
 *   using dedicated pub & sub connections. Origin instance delivers immediately with
 *   zero extra hop, and peer instances deliver upon receiving from Redis (tagged by
 *   `originId` to prevent duplicates!).
 */
export async function createEventBus({
  redisUrl = undefined,
  instanceId = crypto.randomUUID(),
  pubClientOverride = null,
  subClientOverride = null,
} = {}) {
  const listeners = new Set();
  const useRedis = Boolean(redisUrl || (pubClientOverride && subClientOverride));

  let pub = pubClientOverride;
  let sub = subClientOverride;
  let subscribedMatchIds = new Set();

  function dispatchLocal(event) {
    for (const listener of listeners) {
      try {
        listener(event);
      } catch (err) {
        logger.error({ err, eventType: event?.type }, 'EventBus listener failed');
      }
    }
  }

  if (useRedis) {
    if (!pub) {
      pub = new Redis(redisUrl, { maxRetriesPerRequest: 3 });
      pub.on('error', (err) => logger.error({ err }, 'Redis publisher error'));
    }
    if (!sub) {
      sub = new Redis(redisUrl, { maxRetriesPerRequest: 3 });
      sub.on('error', (err) => logger.error({ err }, 'Redis subscriber error'));
    }

    sub.on('message', (channel, raw) => {
      if (!channel.startsWith(CHANNEL_PREFIX)) return;
      let envelope;
      try {
        envelope = JSON.parse(raw);
      } catch {
        return;
      }
      // Origin already dispatched locally for minimal latency — skip self-echo!
      if (envelope?.originId === instanceId) return;
      if (envelope?.payload) {
        dispatchLocal(envelope.payload);
      }
    });
  }

  return {
    mode: useRedis ? 'redis' : 'memory',
    instanceId,

    onEvent(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    async subscribeMatch(matchId) {
      if (!useRedis || subscribedMatchIds.has(matchId)) return;
      await sub.subscribe(`${CHANNEL_PREFIX}${matchId}`);
      subscribedMatchIds.add(matchId);
    },

    async publish(matchId, payload) {
      // Always deliver locally first for sub-10ms origin fan-out.
      dispatchLocal(payload);

      if (useRedis) {
        const envelope = JSON.stringify({
          originId: instanceId,
          payload,
        });
        await pub.publish(`${CHANNEL_PREFIX}${matchId}`, envelope);
      }
    },

    getRedisPublisher() {
      return pub;
    },

    async close() {
      listeners.clear();
      if (useRedis) {
        if (!subClientOverride) await sub.quit().catch(() => {});
        if (!pubClientOverride) await pub.quit().catch(() => {});
      }
    },
  };
}
