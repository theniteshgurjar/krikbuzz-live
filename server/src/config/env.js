import 'dotenv/config';
import { z } from 'zod';

const optionalString = z
  .string()
  .optional()
  .transform((val) => (val && val.trim().length > 0 ? val.trim() : undefined));

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    JWT_EXPIRES_IN: z.string().min(1).default('7d'),
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(14).default(10),
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(30),
    ADMIN_EMAIL: optionalString.pipe(z.string().email().optional()),
    ADMIN_PASSWORD: optionalString.pipe(z.string().min(8).optional()),
    ADMIN_NAME: z.string().min(1).default('Match Admin'),
    SIMULATOR_ENABLED: z
      .enum(['true', 'false'])
      .optional()
      .default('true')
      .transform((val) => val === 'true'),
    SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(500).max(2900).default(2500),
    DEMO_MATCH_ID: z.string().trim().min(1).max(40).default('demo'),
    // Rolling retention for raw Ball documents (0 = keep forever).
    BALL_RETENTION_DAYS: z.coerce.number().int().min(0).max(365).default(3),
    // Optional Redis URL for Phase 9 (G1) multi-instance Pub/Sub & shared rate limiting.
    REDIS_URL: optionalString,
    // AI provider configuration (Phase 6)
    AI_PROVIDER: z.enum(['disabled', 'gemini', 'groq', 'openrouter']).default('disabled'),
    AI_API_KEY: optionalString,
    AI_MODEL: optionalString,
    AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(15000),
    AI_COMMENTARY_BATCH_SIZE: z.coerce.number().int().min(1).max(12).default(8),
    // Minimum spacing between LLM commentary calls (15000ms = max 4 RPM, leaving 11 RPM for Chat/Ask!).
    AI_COMMENTARY_MIN_INTERVAL_MS: z.coerce.number().int().min(0).max(120000).default(15000),
    AI_COMMENTARY_ENABLED: z
      .enum(['true', 'false'])
      .optional()
      .default('true')
      .transform((val) => val === 'true'),
  })
  .superRefine((data, ctx) => {
    if ((data.ADMIN_EMAIL && !data.ADMIN_PASSWORD) || (!data.ADMIN_EMAIL && data.ADMIN_PASSWORD)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'ADMIN_EMAIL and ADMIN_PASSWORD must both be set or both be omitted',
        path: ['ADMIN_EMAIL'],
      });
    }
  });

/**
 * Validates environment variables once at startup.
 * Throws a clear error without printing secret values.
 */
export function loadEnv(source = process.env) {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  const data = parsed.data;
  return Object.freeze({
    ...data,
    corsOrigins: data.CLIENT_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  });
}
