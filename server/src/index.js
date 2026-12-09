import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { env, getIntegrationStatus } from './config/env.js';
import { initFirebase } from './config/firebase.js';
import { seedDemoDataIfEmpty } from './utils/seed.js';

async function bootstrap() {
  try {
    const dbState = await connectDatabase();
    initFirebase();

    if (env.nodeEnv !== 'production' || dbState.mode === 'memory') {
      await seedDemoDataIfEmpty();
    }

    const app = createApp();
    const server = app.listen(env.port, '0.0.0.0', () => {
      console.log(`[FindIt AI] Server listening on port ${env.port} (${env.nodeEnv})`);
      console.log('[FindIt AI] Integrations:', JSON.stringify(getIntegrationStatus()));
    });

    const shutdown = () => {
      console.log('[FindIt AI] Shutting down gracefully...');
      server.close(() => process.exit(0));
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (err) {
    console.error('[FindIt AI] Failed to start server:', err);
    process.exit(1);
  }
}

bootstrap();
