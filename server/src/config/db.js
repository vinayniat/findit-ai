import mongoose from 'mongoose';
import { env } from './env.js';
import { startEmbeddedMongo } from '../utils/embeddedMongo.js';

let fallbackServer = null;
let connectionPromise = null;
let connectionState = {
  mode: 'disconnected',
  uri: '',
};

/**
 * Connects Mongoose to MongoDB Atlas using a cached connection promise
 * so serverless cold starts and warm invocations safely reuse a single pool.
 * Falls back to embedded MongoDB only in local non-serverless development/tests.
 */
export async function connectDatabase() {
  if (mongoose.connection.readyState === 1 && connectionState.mode !== 'disconnected') {
    return connectionState;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = (async () => {
    const isVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
    const forceMemory =
      !isVercel &&
      (process.env.USE_IN_MEMORY_DB === 'true' ||
        process.env.VITEST === 'true' ||
        env.useInMemoryDb);

    let uri = env.mongodbUri;
    let mode = 'atlas';

    if (!uri || forceMemory) {
      if ((env.nodeEnv === 'production' || isVercel) && !forceMemory) {
        throw new Error('MONGODB_URI is required in production and Vercel environments.');
      }
      fallbackServer = await startEmbeddedMongo();
      uri = fallbackServer.uri;
      mode = 'memory';
    }

    mongoose.set('strictQuery', true);
    await mongoose.connect(uri, {
      maxPoolSize: isVercel ? 5 : 10,
      minPoolSize: 0,
      serverSelectionTimeoutMS: isVercel ? 5000 : 10000,
      socketTimeoutMS: 45000,
      directConnection: mode === 'memory',
    });

    connectionState = { mode, uri: mode === 'atlas' ? 'mongodb+srv://***' : uri };
    return connectionState;
  })().catch((err) => {
    connectionPromise = null;
    throw err;
  });

  return connectionPromise;
}

export async function disconnectDatabase() {
  connectionPromise = null;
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
