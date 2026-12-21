import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

mongoose.set('strictQuery', true);

export async function connectDb(uri) {
  await mongoose.connect(uri, {
    autoIndex: true,
    serverSelectionTimeoutMS: 10000,
  });
  logger.info({ readyState: mongoose.connection.readyState }, 'MongoDB connected');
  return mongoose.connection;
}

/**
 * Ensures critical unique/query indexes exist before accepting traffic.
 */
export async function ensureIndexes(models = []) {
  for (const model of models) {
    await model.createIndexes();
  }
  logger.info({ models: models.map((m) => m.modelName) }, 'Database indexes verified');
}

export function getDbStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
}

export async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected');
  }
}
