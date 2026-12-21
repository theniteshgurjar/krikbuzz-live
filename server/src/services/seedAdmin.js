import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { logger } from '../utils/logger.js';

/**
 * Idempotently seeds or upgrades the configured admin account from env vars.
 * Never hardcodes credentials and skips gracefully if env vars are unset.
 */
export async function seedAdminFromEnv(env) {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    logger.info('Admin bootstrap skipped (ADMIN_EMAIL / ADMIN_PASSWORD not configured)');
    return null;
  }

  const email = env.ADMIN_EMAIL.trim().toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== 'admin') {
      existing.role = 'admin';
      await existing.save();
      logger.info({ email }, 'Existing user promoted to admin via env bootstrap');
    } else {
      logger.info({ email }, 'Admin account already exists');
    }
    return existing;
  }

  const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, env.BCRYPT_SALT_ROUNDS);
  const admin = await User.create({
    email,
    name: env.ADMIN_NAME || 'Match Admin',
    passwordHash,
    role: 'admin',
  });
  logger.info({ email }, 'Admin account created from environment configuration');
  return admin;
}
