import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getIntegrationStatus } from '../config/env.js';
import { isFirebaseAuthEnabled, verifyFirebaseIdToken } from '../config/firebase.js';
import { signSessionToken } from '../middleware/auth.js';
import { User } from '../models/User.js';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  campusId: z.string().trim().max(40).optional(),
  department: z.string().trim().max(80).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export function serializeUser(user) {
  return {
    id: user._id,
    firebaseUid: user.firebaseUid || '',
    name: user.name,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    photoUrl: user.photoUrl || '',
    role: user.role,
    campusId: user.campusId || '',
    department: user.department || '',
    campusVerified: Boolean(user.campusVerified),
    authProvider: user.authProvider,
  };
}

export async function registerUser(req, res, next) {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors });
    }

    const { name, email, password, campusId = '', department = '' } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    // Role is strictly 'user' and campusVerified is false on public registration
    const user = await User.create({
      name,
      email: normalizedEmail,
      passwordHash,
      role: 'user',
      campusId,
      department,
      campusVerified: false,
      authProvider: 'dev-local',
    });

    const token = signSessionToken(user);
    return res.status(201).json({
      token,
      user: serializeUser(user),
      integrationStatus: getIntegrationStatus(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function loginUser(req, res, next) {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors });
    }

    const { email, password } = parsed.data;
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');

    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signSessionToken(user);
    return res.json({
      token,
      user: serializeUser(user),
      integrationStatus: getIntegrationStatus(),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Exchanges a verified Firebase ID token (Google Sign-In or Firebase Email/Password)
 * for a MongoDB user profile and secure backend session JWT.
 * - Existing users are logged in directly (safely linked only when email_verified is true).
 * - New users are auto-created from Google/Firebase profile data with no manual form required.
 */
export async function exchangeFirebaseSession(req, res, next) {
  try {
    if (!isFirebaseAuthEnabled()) {
      return res.status(503).json({
        error:
          'Firebase Admin SDK is not configured on the server. Add FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY in server/.env.',
      });
    }

    const { idToken, name, photoUrl, campusId, department } = req.body;
    if (!idToken || typeof idToken !== 'string') {
      return res.status(400).json({ error: 'Firebase idToken is required.' });
    }

    let decoded;
    try {
      decoded = await verifyFirebaseIdToken(idToken);
    } catch {
      return res.status(401).json({ error: 'Invalid or expired Firebase authentication token.' });
    }

    const email = decoded.email?.toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'Authenticated account does not provide an email address.' });
    }

    const isEmailVerified = Boolean(decoded.email_verified);
    const providerId = decoded.firebase?.sign_in_provider;
    const resolvedProvider = providerId === 'google.com' ? 'google' : 'firebase';
    const resolvedName = (decoded.name || name || email.split('@')[0]).trim().slice(0, 80);
    const resolvedPhoto = decoded.picture || photoUrl || '';

    // 1. Match directly by Firebase/Google UID first
    let user = await User.findOne({ firebaseUid: decoded.uid });
    let isNewUser = false;

    // 2. If not matched by UID, check by email ONLY when the email is verified
    if (!user) {
      const existingByEmail = await User.findOne({ email });
      if (existingByEmail) {
        if (!isEmailVerified) {
          return res.status(403).json({
            error:
              'Cannot link to an existing account because your provider email address is not verified.',
          });
        }
        user = existingByEmail;
      }
    }

    if (!user) {
      // Auto-provision new user directly from Google/Firebase profile; never invent campusId
      isNewUser = true;
      user = await User.create({
        firebaseUid: decoded.uid,
        email,
        emailVerified: isEmailVerified,
        name: resolvedName,
        photoUrl: resolvedPhoto,
        campusId: typeof campusId === 'string' ? campusId.trim().slice(0, 40) : '',
        department: typeof department === 'string' ? department.trim().slice(0, 80) : '',
        campusVerified: false,
        role: decoded.admin === true ? 'admin' : 'user',
        authProvider: resolvedProvider,
        lastLoginAt: new Date(),
      });
    } else {
      if (!user.isActive) {
        return res.status(403).json({ error: 'This account has been deactivated.' });
      }
      user.firebaseUid = decoded.uid;
      if (isEmailVerified) user.emailVerified = true;
      if (resolvedPhoto) user.photoUrl = resolvedPhoto;
      if (!user.name && resolvedName) user.name = resolvedName;
      if (user.authProvider === 'dev-local' && resolvedProvider === 'google') {
        user.authProvider = 'google';
      }
      user.lastLoginAt = new Date();
      await user.save();
    }

    const token = signSessionToken(user);
    return res.status(isNewUser ? 201 : 200).json({
      token,
      isNewUser,
      user: serializeUser(user),
      integrationStatus: getIntegrationStatus(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getCurrentUser(req, res) {
  return res.json({
    user: serializeUser(req.user),
    integrationStatus: getIntegrationStatus(),
  });
}
