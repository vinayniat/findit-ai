import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import * as firebaseConfig from '../src/config/firebase.js';
import { User } from '../src/models/User.js';

let app;

beforeAll(async () => {
  process.env.USE_IN_MEMORY_DB = 'true';
  await connectDatabase();
  app = createApp();
}, 30000);

afterAll(async () => {
  vi.restoreAllMocks();
  await disconnectDatabase();
});

describe('Google & Firebase Authentication Flow Tests', () => {
  it('auto-creates a new user on first Google Sign-In without requiring campus ID or inventing verification', async () => {
    vi.spyOn(firebaseConfig, 'isFirebaseAuthEnabled').mockReturnValue(true);
    vi.spyOn(firebaseConfig, 'verifyFirebaseIdToken').mockResolvedValueOnce({
      uid: 'google-uid-new-101',
      email: 'new.google.user@gmail.com',
      email_verified: true,
      name: 'Neha Verma',
      picture: 'https://lh3.googleusercontent.com/a/example-photo',
      firebase: { sign_in_provider: 'google.com' },
    });

    const res = await request(app).post('/api/auth/firebase').send({
      idToken: 'mock-valid-google-id-token-1',
    });

    expect(res.status).toBe(201);
    expect(res.body.isNewUser).toBe(true);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({
      firebaseUid: 'google-uid-new-101',
      name: 'Neha Verma',
      email: 'new.google.user@gmail.com',
      emailVerified: true,
      photoUrl: 'https://lh3.googleusercontent.com/a/example-photo',
      campusId: '',
      campusVerified: false,
      role: 'user',
      authProvider: 'google',
    });

    // Session token returned works seamlessly against /api/auth/me
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('new.google.user@gmail.com');
  });

  it('logs in an existing Google user directly without creating duplicates', async () => {
    vi.spyOn(firebaseConfig, 'isFirebaseAuthEnabled').mockReturnValue(true);
    vi.spyOn(firebaseConfig, 'verifyFirebaseIdToken').mockResolvedValueOnce({
      uid: 'google-uid-new-101',
      email: 'new.google.user@gmail.com',
      email_verified: true,
      name: 'Neha Verma',
      picture: 'https://lh3.googleusercontent.com/a/updated-photo',
      firebase: { sign_in_provider: 'google.com' },
    });

    const res = await request(app).post('/api/auth/firebase').send({
      idToken: 'mock-valid-google-id-token-2',
    });

    expect(res.status).toBe(200);
    expect(res.body.isNewUser).toBe(false);
    expect(res.body.user.photoUrl).toBe('https://lh3.googleusercontent.com/a/updated-photo');

    const count = await User.countDocuments({ email: 'new.google.user@gmail.com' });
    expect(count).toBe(1);
  });

  it('safely links an existing email/password account when email is verified and blocks unverified linking', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Rohan Mehta',
      email: 'rohan.existing@campus.edu',
      password: 'Password123',
      campusId: 'NIAT-2026-0900',
      department: 'AI & ML',
    });
    expect(reg.status).toBe(201);

    vi.spyOn(firebaseConfig, 'isFirebaseAuthEnabled').mockReturnValue(true);

    // Attempt linking with unverified email must be rejected (403)
    vi.spyOn(firebaseConfig, 'verifyFirebaseIdToken').mockResolvedValueOnce({
      uid: 'unverified-uid-999',
      email: 'rohan.existing@campus.edu',
      email_verified: false,
      name: 'Spoofed Name',
      firebase: { sign_in_provider: 'password' },
    });

    const blocked = await request(app).post('/api/auth/firebase').send({
      idToken: 'mock-unverified-token',
    });
    expect(blocked.status).toBe(403);

    // Verified Google email links safely and preserves existing campusId/department
    vi.spyOn(firebaseConfig, 'verifyFirebaseIdToken').mockResolvedValueOnce({
      uid: 'google-uid-rohan-777',
      email: 'rohan.existing@campus.edu',
      email_verified: true,
      name: 'Rohan Mehta',
      picture: 'https://lh3.googleusercontent.com/a/rohan-photo',
      firebase: { sign_in_provider: 'google.com' },
    });

    const linked = await request(app).post('/api/auth/firebase').send({
      idToken: 'mock-verified-google-token',
    });
    expect(linked.status).toBe(200);
    expect(linked.body.isNewUser).toBe(false);
    expect(linked.body.user).toMatchObject({
      firebaseUid: 'google-uid-rohan-777',
      email: 'rohan.existing@campus.edu',
      campusId: 'NIAT-2026-0900',
      department: 'AI & ML',
      photoUrl: 'https://lh3.googleusercontent.com/a/rohan-photo',
      authProvider: 'google',
    });

    const count = await User.countDocuments({ email: 'rohan.existing@campus.edu' });
    expect(count).toBe(1);
  });

  it('rejects missing or invalid Firebase ID tokens cleanly', async () => {
    vi.spyOn(firebaseConfig, 'isFirebaseAuthEnabled').mockReturnValue(true);

    const missing = await request(app).post('/api/auth/firebase').send({});
    expect(missing.status).toBe(400);

    vi.spyOn(firebaseConfig, 'verifyFirebaseIdToken').mockRejectedValueOnce(new Error('Token expired'));
    const invalid = await request(app).post('/api/auth/firebase').send({ idToken: 'bad-token' });
    expect(invalid.status).toBe(401);
  });
});
