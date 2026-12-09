import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import { getDatabaseStatus } from './config/db.js';
import { env, getIntegrationStatus } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import adminRoutes from './routes/adminRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import authRoutes from './routes/authRoutes.js';
import itemRoutes from './routes/itemRoutes.js';
import matchRoutes from './routes/matchRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import recoveryRoutes from './routes/recoveryRoutes.js';
import verificationRoutes from './routes/verificationRoutes.js';
import { LOCAL_UPLOADS_DIR } from './services/storageService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistPath = path.resolve(__dirname, '../../client/dist');
const isVercelRuntime = () => process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);

function getAllowedCorsOrigins() {
  const origins = env.clientOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  for (const hostVar of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (hostVar) {
      origins.push(hostVar.startsWith('http') ? hostVar : `https://${hostVar}`);
    }
  }
  return Array.from(new Set(origins));
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    })
  );

  const allowedOrigins = getAllowedCorsOrigins();

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (allowedOrigins.includes(origin) || env.nodeEnv !== 'production') {
          return cb(null, true);
        }
        return cb(new Error('Not allowed by CORS policy'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Rate limit exceeded. Please try again shortly.' },
  });

  app.get('/health', (_req, res) => {
    const db = getDatabaseStatus();
    res.status(db.connected ? 200 : 503).json({
      status: db.connected ? 'ok' : 'degraded',
      service: 'findit-ai-api',
      uptimeSeconds: Math.round(process.uptime()),
      database: db,
      integrations: getIntegrationStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/system/status', (_req, res) => {
    res.json({
      integrations: getIntegrationStatus(),
      database: getDatabaseStatus(),
      nodeEnv: env.nodeEnv,
    });
  });

  if (!isVercelRuntime()) {
    fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
    app.use('/uploads', express.static(LOCAL_UPLOADS_DIR));
  }

  app.use('/api', apiLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/items', itemRoutes);
  app.use('/api/matches', matchRoutes);
  app.use('/api/verifications', verificationRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/recovery', recoveryRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/analytics', analyticsRoutes);

  // Serve built Vite frontend in non-Vercel production or when client/dist exists locally
  if (!isVercelRuntime() && fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path === '/health' || req.path.startsWith('/uploads')) {
        return next();
      }
      return res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
