import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { isFirebaseAuthEnabled, verifyFirebaseIdToken } from '../config/firebase.js';
import { User } from '../models/User.js';

export function signSessionToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      provider: user.authProvider || 'dev-local',
    },
    env.jwtSecret,
    { expiresIn: '7d' }
  );
}

// Keep alias for backward compatibility
export const signDevToken = signSessionToken;

async function resolveUserFromToken(token) {
  // 1. Verify signed backend session JWT (issued on email/password login or Firebase exchange)
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    if (payload?.sub) {
      const user = await User.findById(payload.sub);
      if (user) return user;
    }
  } catch {
    // Fall through to check if token is a raw Firebase ID token
  }

  // 2. If Firebase Admin is configured, verify as Firebase ID token
  if (isFirebaseAuthEnabled()) {
    try {
      const decoded = await verifyFirebaseIdToken(token);
      const email = decoded.email?.toLowerCase();
      let user = await User.findOne({ firebaseUid: decoded.uid });

      if (!user && email && decoded.email_verified === true) {
        user = await User.findOne({ email });
        if (user) {
          user.firebaseUid = decoded.uid;
          user.emailVerified = true;
          if (decoded.picture && !user.photoUrl) user.photoUrl = decoded.picture;
          await user.save();
        }
      }

      if (!user && email) {
        user = await User.create({
          firebaseUid: decoded.uid,
          email,
          emailVerified: Boolean(decoded.email_verified),
          name: decoded.name || email.split('@')[0],
          photoUrl: decoded.picture || '',
          role: decoded.admin === true ? 'admin' : 'user',
          campusVerified: false,
          authProvider: decoded.firebase?.sign_in_provider === 'google.com' ? 'google' : 'firebase',
        });
      }
      return user;
    } catch {
      return null;
    }
  }

  return null;
}

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Empty token.' });
    }

    const user = await resolveUserFromToken(token);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }

    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: 'Authentication verification failed.' });
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        const user = await resolveUserFromToken(token);
        if (user && user.isActive) {
          req.user = user;
        }
      }
    }
  } catch {
    // Ignore optional auth failures
  }
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'Forbidden. Administrator privileges are required for this endpoint.',
    });
  }
  return next();
}
