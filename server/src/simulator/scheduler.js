import { logger } from '../utils/logger.js';

/**
 * Non-overlapping delivery scheduler using chained setTimeout (never setInterval).
 * Adjusts delay by tick duration so cadence stays tightly near intervalMs (e.g. 2500ms < 3000ms).
 */
export function createSimulatorScheduler({ matchId, intervalMs = 2500, simulatorService }) {
  let timer = null;
  let running = false;
  let inFlight = false;
  let lastError = null;
  let totalTicks = 0;

  async function tick() {
    if (!running) return;
    inFlight = true;
    const started = Date.now();
    try {
      await simulatorService.stepDelivery(matchId);
      totalTicks += 1;
      lastError = null;
    } catch (err) {
      lastError = err.message;
      logger.error({ err, matchId }, 'Simulator tick failed; will retry on next cycle');
    } finally {
      inFlight = false;
      if (running) {
        const elapsed = Date.now() - started;
        const nextDelay = Math.max(100, intervalMs - elapsed);
        timer = setTimeout(tick, nextDelay);
        timer.unref?.();
      }
    }
  }

  return {
    start() {
      if (running) return;
      running = true;
      logger.info({ matchId, intervalMs }, 'Simulator scheduler started');
      timer = setTimeout(tick, 250);
      timer.unref?.();
    },
    async stop() {
      running = false;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      // Wait briefly if a delivery transaction is mid-flight during graceful shutdown.
      const waitStart = Date.now();
      while (inFlight && Date.now() - waitStart < 5000) {
        await new Promise((r) => setTimeout(r, 50));
      }
      logger.info({ matchId, totalTicks }, 'Simulator scheduler stopped');
    },
    getStatus: () => ({
      running,
      inFlight,
      intervalMs,
      totalTicks,
      lastError,
      lastDeliveryLatencyMs: simulatorService.getLastDeliveryLatencyMs(),
    }),
  };
}
