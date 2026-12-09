import admin from 'firebase-admin';
import crypto from 'node:crypto';
import { env } from './env.js';

let firebaseInitialized = false;
let bucketInstance = null;

export function initFirebase() {
  if (firebaseInitialized) return true;
  if (!env.firebaseProjectId || !env.firebaseClientEmail || !env.firebasePrivateKey) {
    return false;
  }

  try {
    if (admin.apps.length === 0) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: env.firebaseProjectId,
          clientEmail: env.firebaseClientEmail,
          privateKey: env.firebasePrivateKey,
        }),
        storageBucket: env.firebaseStorageBucket || undefined,
      });
    }
    if (env.firebaseStorageBucket) {
      bucketInstance = admin.storage().bucket();
    }
    firebaseInitialized = true;
    return true;
  } catch (err) {
    console.error('[Firebase] Initialization failed:', err.message);
    return false;
  }
}

export function isFirebaseAuthEnabled() {
  return initFirebase();
}

export function isFirebaseStorageEnabled() {
  return initFirebase() && Boolean(bucketInstance);
}

export async function verifyFirebaseIdToken(idToken) {
  if (!initFirebase()) {
    throw new Error('Firebase Admin is not configured');
  }
  return admin.auth().verifyIdToken(idToken);
}

/**
 * Uploads an image buffer securely to Firebase Storage and returns a signed URL or storage path.
 */
export async function uploadBufferToFirebaseStorage(buffer, originalName, mimeType, folder = 'items') {
  if (!isFirebaseStorageEnabled()) {
    throw new Error('Firebase Storage is not configured');
  }

  const ext = originalName.split('.').pop()?.toLowerCase() || 'jpg';
  const objectName = `${folder}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const file = bucketInstance.file(objectName);

  await file.save(buffer, {
    metadata: {
      contentType: mimeType,
      cacheControl: 'private, max-age=3600',
    },
    resumable: false,
  });

  const [signedUrl] = await file.getSignedUrl({
    action: 'read',
    expires: Date.now() + 7 * 24 * 60 * 60 * 1000,
  });

  return {
    storagePath: objectName,
    url: signedUrl,
    provider: 'firebase-storage',
  };
}
