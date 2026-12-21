import { connectDb, disconnectDb, ensureIndexes } from '../config/db.js';
import { loadEnv } from '../config/env.js';
import { User } from '../models/User.js';
import { seedAdminFromEnv } from '../services/seedAdmin.js';
import { logger } from '../utils/logger.js';

async function main() {
  const env = loadEnv();
  await connectDb(env.MONGODB_URI);
  await ensureIndexes([User]);
  const admin = await seedAdminFromEnv(env);
  if (!admin) {
    logger.warn('No admin seeded because ADMIN_EMAIL / ADMIN_PASSWORD are not set');
  }
  await disconnectDb();
}

main().catch(async (err) => {
  logger.error({ err }, 'Admin seed script failed');
  await disconnectDb().catch(() => {});
  process.exit(1);
});
