import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectDb, disconnectDb, ensureIndexes } from '../../src/config/db.js';

let replSet = null;

/**
 * Starts an in-memory MongoDB single-node replica set so transactions and unique
 * indexes behave identically to MongoDB Atlas in automated tests.
 */
export async function startTestDb(models = []) {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ launchTimeout: 45000 }],
  });
  const uri = replSet.getUri();
  await connectDb(uri);
  if (models.length > 0) {
    await ensureIndexes(models);
  }
  return uri;
}

export async function clearTestDb() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

export async function stopTestDb() {
  await disconnectDb();
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}

export function makeTestEnv(overrides = {}) {
  return Object.freeze({
    NODE_ENV: 'test',
    PORT: 0,
    LOG_LEVEL: 'silent',
    CLIENT_ORIGIN: 'http://localhost:5173',
    corsOrigins: ['http://localhost:5173'],
    MONGODB_URI: 'mongodb://127.0.0.1:27017/test',
    JWT_SECRET: 'test-secret-that-is-definitely-longer-than-32-chars',
    JWT_EXPIRES_IN: '1h',
    BCRYPT_SALT_ROUNDS: 4,
    AUTH_RATE_LIMIT_WINDOW_MS: 60000,
    AUTH_RATE_LIMIT_MAX: 100,
    ADMIN_EMAIL: undefined,
    ADMIN_PASSWORD: undefined,
    ADMIN_NAME: 'Match Admin',
    SIMULATOR_ENABLED: false,
    SIMULATOR_INTERVAL_MS: 2500,
    DEMO_MATCH_ID: 'demo',
    BALL_RETENTION_DAYS: 3,
    AI_PROVIDER: 'disabled',
    AI_API_KEY: undefined,
    AI_MODEL: undefined,
    AI_TIMEOUT_MS: 5000,
    AI_COMMENTARY_BATCH_SIZE: 5,
    AI_COMMENTARY_ENABLED: true,
    ...overrides,
  });
}
