import { createApp } from '../server/src/app.js';
import { connectDatabase } from '../server/src/config/db.js';
import { initFirebase } from '../server/src/config/firebase.js';

let initPromise = null;
let appInstance = null;

async function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      await connectDatabase();
      initFirebase();
      if (!appInstance) {
        appInstance = createApp();
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return appInstance;
}

export default async function handler(req, res) {
  try {
    const app = await ensureInitialized();
    return app(req, res);
  } catch (err) {
    console.error('[Vercel Handler] Initialization error:', err.message);
    return res.status(500).json({
      error: 'Service initialization failed. Check server configuration and database connectivity.',
    });
  }
}
