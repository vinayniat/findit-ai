import mongoose from 'mongoose';
import { env } from './env.js';
import { startEmbeddedMongo } from '../utils/embeddedMongo.js';

let fallbackServer = null;
let connectionState = {
  mode: 'disconnected',
  uri: '',
};

/**
 * Connects Mongoose to MongoDB Atlas if configured, or starts a fast
 * in-memory MongoDB wire-protocol server in non-production / explicit fallback mode
 * so real Mongoose schemas, projections, populate, and aggregations execute cleanly.
 */
export async function connectDatabase() {
  if (mongoose.connection.readyState === 1) {
    return connectionState;
  }

  let uri = env.mongodbUri;
  let mode = 'atlas';
  const forceMemory =
    process.env.USE_IN_MEMORY_DB === 'true' ||
    process.env.VITEST === 'true' ||
    env.useInMemoryDb;

  if (!uri || forceMemory) {
    if (env.nodeEnv === 'production' && !forceMemory) {
      throw new Error('MONGODB_URI is required in production environment.');
    }
    fallbackServer = await startEmbeddedMongo();
    uri = fallbackServer.uri;
    mode = 'memory';
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    directConnection: mode === 'memory',
  });

  connectionState = { mode, uri: mode === 'atlas' ? 'mongodb+srv://***' : uri };
  return connectionState;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (fallbackServer) {
    await fallbackServer.stop();
    fallbackServer = null;
  }
  connectionState = { mode: 'disconnected', uri: '' };
}

export function getDatabaseStatus() {
  return {
    connected: mongoose.connection.readyState === 1,
    mode: connectionState.mode,
  };
}
