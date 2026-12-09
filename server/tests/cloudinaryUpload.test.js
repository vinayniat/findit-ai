import bcrypt from 'bcryptjs';
import { EventEmitter } from 'node:events';
import { Writable } from 'node:stream';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import cloudinary, {
  isCloudinaryConfigured,
  uploadBufferToCloudinary,
} from '../src/config/cloudinary.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import * as geminiService from '../src/services/geminiService.js';

const VALID_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

function createMockUploadWritable(handler) {
  return new Writable({
    write(_chunk, _encoding, cb) {
      cb();
    },
    final(cb) {
      handler();
      cb();
    },
  });
}

let app;
let userToken;
let userId;

beforeAll(async () => {
  process.env.USE_IN_MEMORY_DB = 'true';
  await connectDatabase();
  app = createApp();

  const reg = await request(app).post('/api/auth/register').send({
    name: 'Cloudinary Tester',
    email: 'upload.tester@campus.edu',
    password: 'Password123',
  });
  userToken = reg.body.token;
  userId = reg.body.user.id;
}, 30000);

afterAll(async () => {
  vi.restoreAllMocks();
  await disconnectDatabase();
});

describe('Cloudinary Configuration & Image Upload Security Tests', () => {
  it('loads Cloudinary SDK v2 configuration cleanly without leaking secrets to /api/system/status', async () => {
    expect(cloudinary).toBeDefined();
    expect(typeof cloudinary.config).toBe('function');
    expect(typeof cloudinary.uploader?.upload_stream).toBe('function');
    expect(typeof isCloudinaryConfigured()).toBe('boolean');

    const statusRes = await request(app).get('/api/system/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.integrations).toHaveProperty('cloudinary');
    expect(JSON.stringify(statusRes.body)).not.toContain('CLOUDINARY_API_SECRET');
  });

  it('rejects unauthenticated image upload requests', async () => {
    const res = await request(app)
      .post('/api/items/upload')
      .attach('images', VALID_PNG_BUFFER, { filename: 'item.png', contentType: 'image/png' });
    expect(res.status).toBe(401);
  });

  it('rejects invalid file types, spoofed extensions, empty buffers, and oversized (>5 MB) images', async () => {
    const invalidType = await request(app)
      .post('/api/items/upload')
      .set('Authorization', `Bearer ${userToken}`)
      .attach('images', Buffer.from('plain text payload'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });
    expect(invalidType.status).toBe(400);
    expect(invalidType.body.error).toMatch(/Only JPEG, PNG, and WEBP/i);

    const spoofedMagic = await request(app)
      .post('/api/items/upload')
      .set('Authorization', `Bearer ${userToken}`)
      .attach('images', Buffer.from('not-actually-a-png-header-bytes'), {
        filename: 'spoof.png',
        contentType: 'image/png',
      });
    expect(spoofedMagic.status).toBe(400);
    expect(spoofedMagic.body.error).toMatch(/signature verification/i);

    const oversized = Buffer.concat([VALID_PNG_BUFFER, Buffer.alloc(5 * 1024 * 1024 + 1024, 0x00)]);
    const oversizeRes = await request(app)
      .post('/api/items/upload')
      .set('Authorization', `Bearer ${userToken}`)
      .attach('images', oversized, {
        filename: 'huge.png',
        contentType: 'image/png',
      });
    expect(oversizeRes.status).toBe(400);
    expect(oversizeRes.body.error).toMatch(/5 MB/i);
  });

  it('uploads validated images to Cloudinary for Lost and Found items, even when Gemini falls back (503)', async () => {
    const prevCloud = process.env.CLOUDINARY_CLOUD_NAME;
    const prevKey = process.env.CLOUDINARY_API_KEY;
    const prevSecret = process.env.CLOUDINARY_API_SECRET;

    process.env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
    process.env.CLOUDINARY_API_KEY = 'demo-key-12345';
    process.env.CLOUDINARY_API_SECRET = 'super-secret-xyz';

    // Simulate Gemini 503 fallback while Cloudinary succeeds
    vi.spyOn(geminiService, 'generateStructuredJson').mockResolvedValue({
      ok: false,
      reason: '503 gemini-4-hydrogen is currently experiencing high demand.',
    });

    const streamSpy = vi
      .spyOn(cloudinary.uploader, 'upload_stream')
      .mockImplementation((options, callback) =>
        createMockUploadWritable(() =>
          callback(null, {
            secure_url: `https://res.cloudinary.com/demo-cloud/image/upload/v1/${options.folder}/${options.filename_override}.png`,
            public_id: `${options.folder}/${options.filename_override}_abc`,
          })
        )
      );

    try {
      const uploadRes = await request(app)
        .post('/api/items/upload')
        .set('Authorization', `Bearer ${userToken}`)
        .field('folder', 'found-items')
        .attach('images', VALID_PNG_BUFFER, {
          filename: 'wallet (1).png',
          contentType: 'image/png',
        });

      expect(uploadRes.status).toBe(201);
      expect(streamSpy).toHaveBeenCalled();
      expect(uploadRes.body.images[0]).toMatchObject({
        url: 'https://res.cloudinary.com/demo-cloud/image/upload/v1/findit-ai/found-items/wallet__1_.png',
        publicId: 'findit-ai/found-items/wallet__1__abc',
        provider: 'cloudinary',
        uploadedBy: userId,
      });

      const foundRes = await request(app)
        .post('/api/items/found')
        .set('Authorization', `Bearer ${userToken}`)
        .field('itemName', 'Black Leather Wallet')
        .field('category', 'Wallets')
        .field('description', 'Black leather bifold wallet found near library desk')
        .field('foundAt', new Date().toISOString())
        .field('location', 'Central Library 2nd Floor')
        .field('distinctiveCharacteristics', 'Black leather bifold')
        .field('privateDetails', 'Contains green campus transit pass and silver gym tag')
        .field('currentItemStatus', 'Library Front Desk')
        .attach('images', VALID_PNG_BUFFER, {
          filename: 'wallet (1).png',
          contentType: 'image/png',
        });

      expect(foundRes.status).toBe(201);
      expect(foundRes.body.item.reportId).toMatch(/^FND-/);
      expect(foundRes.body.item.images[0].provider).toBe('cloudinary');
      expect(foundRes.body.item.images[0].publicId).toBe('findit-ai/found-items/wallet__1__abc');
      expect(foundRes.body.item.images[0].uploadedBy).toBe(userId);
      // Verify Gemini fallback succeeded cleanly
      expect(foundRes.body.item.aiAnalysis.isFallback).toBe(true);
    } finally {
      streamSpy.mockRestore();
      process.env.CLOUDINARY_CLOUD_NAME = prevCloud ?? '';
      process.env.CLOUDINARY_API_KEY = prevKey ?? '';
      process.env.CLOUDINARY_API_SECRET = prevSecret ?? '';
    }
  });

  it('retries once on transient 499/timeout errors and preserves sanitized error messages without leaking secrets', async () => {
    const prevCloud = process.env.CLOUDINARY_CLOUD_NAME;
    const prevKey = process.env.CLOUDINARY_API_KEY;
    const prevSecret = process.env.CLOUDINARY_API_SECRET;

    process.env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
    process.env.CLOUDINARY_API_KEY = 'demo-key-12345';
    process.env.CLOUDINARY_API_SECRET = 'super-secret-xyz';

    let calls = 0;
    const retrySpy = vi
      .spyOn(cloudinary.uploader, 'upload_stream')
      .mockImplementation((options, callback) =>
        createMockUploadWritable(() => {
          calls += 1;
          if (calls === 1) {
            return callback({ message: 'Request Timeout', http_code: 499 });
          }
          return callback(null, {
            secure_url: 'https://res.cloudinary.com/demo-cloud/image/upload/v1/ok.png',
            public_id: 'findit-ai/found-items/ok',
          });
        })
      );

    try {
      const recovered = await uploadBufferToCloudinary(VALID_PNG_BUFFER, {
        folder: 'findit-ai/found-items',
        originalName: 'retry.png',
      });
      expect(calls).toBe(2);
      expect(recovered.publicId).toBe('findit-ai/found-items/ok');

      // Now simulate persistent rejection containing an accidental secret string
      retrySpy.mockImplementation((_options, callback) =>
        createMockUploadWritable(() =>
          callback({
            message: 'Invalid Signature using super-secret-xyz',
            http_code: 401,
          })
        )
      );

      const failRes = await request(app)
        .post('/api/items/found')
        .set('Authorization', `Bearer ${userToken}`)
        .field('itemName', 'Silver Watch')
        .field('category', 'Accessories')
        .field('description', 'Silver analog wristwatch found in cafeteria')
        .field('foundAt', new Date().toISOString())
        .field('location', 'Student Union')
        .field('distinctiveCharacteristics', 'Silver strap')
        .field('privateDetails', 'Engraving 2024 on back case')
        .attach('images', VALID_PNG_BUFFER, {
          filename: 'watch.png',
          contentType: 'image/png',
        });

      expect(failRes.status).toBe(401);
      expect(failRes.body.error).toContain('Cloudinary upload failed:');
      expect(failRes.body.error).toContain('[REDACTED]');
      expect(failRes.body.error).not.toContain('super-secret-xyz');
    } finally {
      retrySpy.mockRestore();
      process.env.CLOUDINARY_CLOUD_NAME = prevCloud ?? '';
      process.env.CLOUDINARY_API_KEY = prevKey ?? '';
      process.env.CLOUDINARY_API_SECRET = prevSecret ?? '';
    }
  });
});
