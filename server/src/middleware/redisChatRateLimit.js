/**
 * Distributed exact sliding-window rate limiter backed by Redis Sorted Set + Lua script.
 * Guarantees EXACT 5 messages / 10 seconds across MULTIPLE backend instances atomically.
 */
const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local maxReq = tonumber(ARGV[3])
local member = ARGV[4]

redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local count = redis.call('ZCARD', key)

if count >= maxReq then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retryAfterMs = window
  if oldest[2] then
    retryAfterMs = math.max(100, math.floor(tonumber(oldest[2]) + window - now))
  end
  return {0, 0, retryAfterMs}
end

redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window)
local remaining = math.max(0, maxReq - (count + 1))
return {1, remaining, 0}
`;

export function createRedisSlidingWindowStore(redisClient, { maxRequests = 5, windowMs = 10000 } = {}) {
  return {
    async checkAndConsume(key) {
      const now = Date.now();
      const member = `${now}-${Math.random().toString(36).slice(2, 10)}`;
      const res = await redisClient.eval(
        SLIDING_WINDOW_LUA,
        1,
        `rl:${key}`,
        now,
        windowMs,
        maxRequests,
        member,
      );
      return {
        allowed: Number(res[0]) === 1,
        remaining: Number(res[1]),
        retryAfterMs: Number(res[2]),
      };
    },
    async reset() {
      // No-op in production Redis; keys expire automatically via PEXPIRE.
    },
  };
}
