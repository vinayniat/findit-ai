import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import handler from '../../api/index.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import * as geminiService from '../src/services/geminiService.js';

const serverlessApp = (req, res) => handler(req, res);

let prevVercel;

beforeAll(async () => {
  prevVercel = process.env.VERCEL;
  process.env.USE_IN_MEMORY_DB = 'true';
  await connectDatabase();
  process.env.VERCEL = '1';
}, 30000);

afterAll(async () => {
  if (prevVercel === undefined) delete process.env.VERCEL;
  else process.env.VERCEL = prevVercel;
  vi.restoreAllMocks();
  await disconnectDatabase();
});

describe('Vercel Serverless Entry, Signed Cloudinary Upload & Timeout Tests', () => {
  it('handles /health and /api/system/status via api/index.js with VERCEL=1 without EROFS errors', async () => {
    const health = await request(serverlessApp).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');
    expect(health.body.database.connected).toBe(true);

    const status = await request(serverlessApp).get('/api/system/status');
    expect(status.status).toBe(200);
    expect(status.body.integrations).toBeDefined();
  });

  it('issues signed Cloudinary upload params without exposing secrets and accepts preUploadedImages on Found reports', async () => {
    const reg = await request(serverlessApp).post('/api/auth/register').send({
      name: 'Vercel Tester',
      email: 'vercel.tester@campus.edu',
      password: 'Password123',
    });
    expect(reg.status).toBe(201);
    const token = reg.body.token;

    const unauthSig = await request(serverlessApp)
      .post('/api/items/upload-signature')
      .send({ folder: 'found-items' });
    expect(unauthSig.status).toBe(401);

    const prevCloud = process.env.CLOUDINARY_CLOUD_NAME;
    const prevKey = process.env.CLOUDINARY_API_KEY;
    const prevSecret = process.env.CLOUDINARY_API_SECRET;
    process.env.CLOUDINARY_CLOUD_NAME = 'demo-vercel-cloud';
    process.env.CLOUDINARY_API_KEY = '999888777666';
    process.env.CLOUDINARY_API_SECRET = 'never-leak-this-secret';

    try {
      const sigRes = await request(serverlessApp)
        .post('/api/items/upload-signature')
        .set('Authorization', `Bearer ${token}`)
        .send({ folder: 'found-items' });

      expect(sigRes.status).toBe(200);
      expect(sigRes.body.folder).toBe('findit-ai/found-items');
      expect(sigRes.body.signature).toBeTruthy();
      expect(sigRes.body.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-vercel-cloud/image/upload');
      expect(JSON.stringify(sigRes.body)).not.toContain('never-leak-this-secret');

      // Reject non-Cloudinary URLs
      const badPre = await request(serverlessApp)
        .post('/api/items/found')
        .set('Authorization', `Bearer ${token}`)
        .send({
          itemName: 'Test Wallet',
          category: 'Wallets',
          description: 'Brown leather wallet found near engineering stairs',
          foundAt: new Date().toISOString(),
          location: 'Engineering Block A',
          distinctiveCharacteristics: 'Brown bifold wallet',
          privateDetails: 'Contains student transit pass #8821',
          preUploadedImages: [
            {
              url: 'https://evil.example.com/payload.png',
              publicId: 'bad/id',
              mimeType: 'image/png',
              size: 1024,
            },
          ],
        });
      expect(badPre.status).toBe(400);

      // Accept valid Cloudinary preUploadedImages
      const foundRes = await request(serverlessApp)
        .post('/api/items/found')
        .set('Authorization', `Bearer ${token}`)
        .send({
          itemName: 'Blue HydroFlask Bottle',
          category: 'Accessories',
          description: 'Insulated navy blue water bottle found in reading room',
          foundAt: new Date().toISOString(),
          location: 'Central Library 2nd Floor',
          distinctiveCharacteristics: 'Navy insulated metal bottle',
          privateDetails: 'Has a tiny smiley sticker on bottom rim',
          currentItemStatus: 'Library Front Desk',
          preUploadedImages: [
            {
              url: 'https://res.cloudinary.com/demo-vercel-cloud/image/upload/v1/findit-ai/found-items/bottle.png',
              publicId: 'findit-ai/found-items/bottle',
              mimeType: 'image/png',
              size: 20480,
            },
          ],
        });

      expect(foundRes.status).toBe(201);
      expect(foundRes.body.item.images[0].provider).toBe('cloudinary');
      expect(foundRes.body.item.images[0].publicId).toBe('findit-ai/found-items/bottle');
      expect(foundRes.body.item.privateDetails).toBeUndefined();
    } finally {
      process.env.CLOUDINARY_CLOUD_NAME = prevCloud ?? '';
      process.env.CLOUDINARY_API_KEY = prevKey ?? '';
      process.env.CLOUDINARY_API_SECRET = prevSecret ?? '';
    }
  });

  it('aborts slow operations cleanly via withTimeout helper without hanging serverless functions', async () => {
    const slowPromise = new Promise((resolve) => setTimeout(() => resolve({ ok: true }), 500));
    const res = await geminiService.withTimeout(slowPromise, 20, 'Test Gemini call').catch((e) => ({
      ok: false,
      reason: e.message,
    }));
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('timed out');
  });
});
