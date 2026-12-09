import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { User } from '../src/models/User.js';

// Minimal valid 1x1 PNG buffer for real upload + magic-byte validation tests
const VALID_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

let app;
let userToken;
let finderToken;
let adminToken;
let createdMatchId;
let createdVerificationId;
let createdRecoveryId;

beforeAll(async () => {
  process.env.USE_IN_MEMORY_DB = 'true';
  await connectDatabase();
  app = createApp();

  const adminHash = await bcrypt.hash('AdminSecret@2026', 10);
  await User.create({
    name: 'Campus Security Admin',
    email: 'security.admin@campus.edu',
    passwordHash: adminHash,
    role: 'admin',
  });
}, 60000);

afterAll(async () => {
  await disconnectDatabase();
});

describe('FindIt AI End-to-End API & Multi-Agent Workflow', () => {
  it('registers users, enforces role=user, logs in user and admin, and blocks unauthorized admin access', async () => {
    const regUser = await request(app).post('/api/auth/register').send({
      name: 'Maya Student',
      email: 'maya@campus.edu',
      password: 'Password123',
      role: 'admin', // Attempt privilege escalation — must be ignored!
    });
    expect(regUser.status).toBe(201);
    expect(regUser.body.user.role).toBe('user');
    userToken = regUser.body.token;

    const regFinder = await request(app).post('/api/auth/register').send({
      name: 'Liam Finder',
      email: 'liam@campus.edu',
      password: 'Password123',
    });
    expect(regFinder.status).toBe(201);
    finderToken = regFinder.body.token;

    const loginAdmin = await request(app).post('/api/auth/login').send({
      email: 'security.admin@campus.edu',
      password: 'AdminSecret@2026',
    });
    expect(loginAdmin.status).toBe(200);
    expect(loginAdmin.body.user.role).toBe('admin');
    adminToken = loginAdmin.body.token;

    // Non-admin must receive 403 on admin endpoints
    const forbidden = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('rejects invalid image uploads and runs AI image analysis on valid PNGs', async () => {
    const invalidUpload = await request(app)
      .post('/api/items/analyze-image')
      .set('Authorization', `Bearer ${userToken}`)
      .attach('images', Buffer.from('malicious text file'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(invalidUpload.status).toBe(400);

    const validUpload = await request(app)
      .post('/api/items/analyze-image')
      .set('Authorization', `Bearer ${userToken}`)
      .field('hintText', 'Black Logitech wireless mouse')
      .attach('images', VALID_PNG_BUFFER, {
        filename: 'mouse.png',
        contentType: 'image/png',
      });
    expect(validUpload.status).toBe(200);
    expect(validUpload.body.analysis).toBeDefined();
    expect(validUpload.body.analysis.category).toBe('Electronics');
  });

  it('creates a Lost Item, creates a Found Item with Private Vault, triggers AI Matching, and redacts private details publicly', async () => {
    const now = Date.now();
    const lostRes = await request(app)
      .post('/api/items/lost')
      .set('Authorization', `Bearer ${userToken}`)
      .field('itemName', 'Logitech MX Master 3S Wireless Mouse')
      .field('category', 'Electronics')
      .field('description', 'Graphite black ergonomic wireless mouse with thumb scroll wheel')
      .field('lastSeenAt', new Date(now - 3 * 3600 * 1000).toISOString())
      .field('location', 'Engineering Computer Lab 204')
      .field('distinctiveCharacteristics', 'Blue tape strip on bottom sensor edge')
      .attach('images', VALID_PNG_BUFFER, {
        filename: 'lost-mouse.png',
        contentType: 'image/png',
      });

    expect(lostRes.status).toBe(201);
    expect(lostRes.body.item.reportId).toMatch(/^LST-/);

    const foundRes = await request(app)
      .post('/api/items/found')
      .set('Authorization', `Bearer ${finderToken}`)
      .field('itemName', 'Black Ergonomic Wireless Mouse')
      .field('category', 'Electronics')
      .field('description', 'Graphite black wireless mouse with side scroll wheel found near workstation')
      .field('foundAt', new Date(now - 1 * 3600 * 1000).toISOString())
      .field('location', 'Engineering Lab 204')
      .field('distinctiveCharacteristics', 'Dark ergonomic wireless mouse')
      .field('privateDetails', 'Has a blue electrical tape strip on bottom edge and USB Bolt receiver inside compartment')
      .field('hiddenMarkings', 'Blue tape strip underneath')
      .field('contents', 'Logi Bolt USB receiver')
      .field('currentItemStatus', 'Department Office')
      .attach('images', VALID_PNG_BUFFER, {
        filename: 'found-mouse.png',
        contentType: 'image/png',
      });

    expect(foundRes.status).toBe(201);
    expect(foundRes.body.item.reportId).toMatch(/^FND-/);
    expect(foundRes.body.workflow.matchesFound).toBeGreaterThanOrEqual(1);
    createdMatchId = foundRes.body.workflow.topMatches[0].matchId;

    // Public browse MUST NOT expose privateDetails
    const browseRes = await request(app).get('/api/items/browse?type=found');
    expect(browseRes.status).toBe(200);
    expect(browseRes.body.items[0].privateDetails).toBeUndefined();
    expect(browseRes.body.items[0].privateAttributes).toBeUndefined();

    // Notifications created for lost item owner
    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${userToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.notifications.length).toBeGreaterThanOrEqual(1);
    expect(notifRes.body.notifications[0].message).not.toContain('USB Bolt receiver');
  });

  it('runs Ownership Verification without auto-approving, then Admin approves and completes Recovery', async () => {
    const startVer = await request(app)
      .post('/api/verifications/start')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ matchId: createdMatchId });

    expect(startVer.status).toBe(201);
    createdVerificationId = startVer.body.verification.verificationId;
    const questions = startVer.body.verification.questions;
    expect(questions.length).toBeGreaterThanOrEqual(3);

    const answers = {};
    questions.forEach((q, idx) => {
      answers[q.questionId] =
        idx === 0
          ? 'Blue electrical tape strip on bottom edge'
          : idx === 1
          ? 'Logi Bolt USB receiver stored inside'
          : 'Engineering Lab 204 two hours ago';
    });

    const submitVer = await request(app)
      .post(`/api/verifications/${createdVerificationId}/submit`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ answers });

    expect(submitVer.status).toBe(200);
    // AI alone never sets adminDecision to Approved
    expect(submitVer.body.verification.adminDecision.decision).toBe('Pending');
    createdRecoveryId = submitVer.body.recoveryRecord.recoveryId;
    expect(submitVer.body.recoveryRecord.status).toBe('Awaiting Admin Approval');

    // Admin approves recovery
    const approveRes = await request(app)
      .patch(`/api/admin/verifications/${createdVerificationId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'Approved', notes: 'Matched private tape & USB receiver' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.recoveryRecord.status).toBe('Approved for Handoff');

    // Admin marks item Recovered
    const recoverRes = await request(app)
      .patch(`/api/admin/recovery/${createdRecoveryId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Recovered' });
    expect(recoverRes.status).toBe(200);
    expect(recoverRes.body.recovery.status).toBe('Recovered');

    // Analytics reflects real database state
    const analyticsRes = await request(app)
      .get('/api/analytics/full')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.summary.totalLost).toBe(1);
    expect(analyticsRes.body.summary.totalFound).toBe(1);
    expect(analyticsRes.body.summary.recoveredCount).toBe(1);
  });

  it('supports admin matching weight updates, suspicious flagging, and notification read tracking', async () => {
    const weightsRes = await request(app)
      .put('/api/admin/config/weights')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        weights: {
          imageSimilarity: 40,
          descriptionSimilarity: 25,
          categorySimilarity: 15,
          locationProximity: 10,
          timestampCompatibility: 5,
          distinctiveCharacteristics: 5,
        },
        minimumMatchScore: 40,
      });
    expect(weightsRes.status).toBe(200);
    expect(weightsRes.body.config.weights.imageSimilarity).toBeCloseTo(0.4, 2);

    const browseBefore = await request(app).get('/api/items/browse?type=lost');
    const lostReportId = browseBefore.body.items[0].reportId;

    const flagRes = await request(app)
      .patch(`/api/admin/items/lost/${lostReportId}/flag`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isSuspicious: true, suspiciousReason: 'Test moderation flag' });
    expect(flagRes.status).toBe(200);
    expect(flagRes.body.item.isSuspicious).toBe(true);

    const browseAfter = await request(app).get('/api/items/browse?type=lost');
    expect(browseAfter.body.items.length).toBe(0);

    const readAll = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${userToken}`);
    expect(readAll.status).toBe(200);

    const notifsAfter = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${userToken}`);
    expect(notifsAfter.body.unreadCount).toBe(0);
  });
});
