/**
 * Exact sliding-window rate limiter (default: 5 messages per 10 seconds per fan).
 * Uses a pluggable async store interface so Phase 9 swaps seamlessly to Redis.
 */
export function createInMemorySlidingWindowStore({ maxRequests = 5, windowMs = 10000 } = {}) {
  const buckets = new Map();

  // Periodic cleanup prevents unbounded Map growth from idle users.
  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const recent = timestamps.filter((ts) => ts > cutoff);
      if (recent.length === 0) buckets.delete(key);
      else buckets.set(key, recent);
    }
  }, Math.max(windowMs, 30000));
  cleanupTimer.unref?.();

  return {
    async checkAndConsume(key) {
      const now = Date.now();
      const cutoff = now - windowMs;
      const existing = buckets.get(key) || [];
      const active = existing.filter((ts) => ts > cutoff);

      if (active.length >= maxRequests) {
        const oldest = active[0];
        const retryAfterMs = Math.max(100, oldest + windowMs - now);
        buckets.set(key, active);
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs,
        };
      }

      active.push(now);
      buckets.set(key, active);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - active.length),
        retryAfterMs: 0,
      };
    },
    async reset() {
      buckets.clear();
    },
  };
}

export function createChatRateLimiter({
  maxRequests = 5,
  windowMs = 10000,
  store = null,
} = {}) {
  const activeStore = store || createInMemorySlidingWindowStore({ maxRequests, windowMs });

  const middleware = async (req, res, next) => {
    const key = req.user?._id ? `chat:user:${req.user._id.toString()}` : `chat:ip:${req.ip}`;
    const result = await activeStore.checkAndConsume(key);

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      const retryAfterSec = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: 'Rate limit exceeded: maximum 5 messages per 10 seconds',
        code: 'CHAT_RATE_LIMITED',
        retryAfterMs: result.retryAfterMs,
      });
    }
    return next();
  };

  middleware.store = activeStore;
  return middleware;
}
