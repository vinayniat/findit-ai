import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const isRealValue = (val) =>
  Boolean(val) &&
  typeof val === 'string' &&
  val.trim() !== '' &&
  !val.includes('your-') &&
  !val.includes('1234567890');

export const REQUIRED_FIREBASE_ENV_KEYS = [
  ['VITE_FIREBASE_API_KEY', firebaseConfig.apiKey],
  ['VITE_FIREBASE_AUTH_DOMAIN', firebaseConfig.authDomain],
  ['VITE_FIREBASE_PROJECT_ID', firebaseConfig.projectId],
  ['VITE_FIREBASE_STORAGE_BUCKET', firebaseConfig.storageBucket],
  ['VITE_FIREBASE_MESSAGING_SENDER_ID', firebaseConfig.messagingSenderId],
  ['VITE_FIREBASE_APP_ID', firebaseConfig.appId],
];

export function getMissingFirebaseEnvVars() {
  return REQUIRED_FIREBASE_ENV_KEYS.filter(([, val]) => !isRealValue(val)).map(([key]) => key);
}

export const isFirebaseClientConfigured =
  isRealValue(firebaseConfig.apiKey) &&
  isRealValue(firebaseConfig.authDomain) &&
  isRealValue(firebaseConfig.projectId) &&
  isRealValue(firebaseConfig.appId);

let auth = null;
if (isFirebaseClientConfigured) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
}

function mapFirebaseAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    const cancelled = new Error('Google sign-in popup was closed before completing authentication.');
    cancelled.code = 'POPUP_CANCELLED';
    return cancelled;
  }
  if (code === 'auth/popup-blocked') {
    return new Error('Sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return new Error('An account already exists with this email using a different sign-in method.');
  }
  if (code === 'auth/api-key-not-valid.-please-pass-a-valid-api-key.' || code === 'auth/invalid-api-key') {
    return new Error('Invalid Firebase Web API key (VITE_FIREBASE_API_KEY). Verify the key in Firebase Console and restart Vite.');
  }
  if (code === 'auth/network-request-failed') {
    return new Error('Network error during authentication. Please check your connection and try again.');
  }
  return err instanceof Error ? err : new Error('Authentication failed.');
}

export async function firebaseRegisterEmail(name, email, password) {
  if (!auth) throw new Error('Firebase Web SDK is not configured.');
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (name) {
      await updateProfile(cred.user, { displayName: name });
    }
    return cred.user.getIdToken(true);
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}

export async function firebaseLoginEmail(email, password) {
  if (!auth) throw new Error('Firebase Web SDK is not configured.');
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    return cred.user.getIdToken();
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}

/**
 * Opens Google's account picker popup via Firebase GoogleAuthProvider
 * and returns the verified ID token + Google profile metadata.
 */
export async function firebaseLoginGoogle() {
  if (!auth) {
    const missing = getMissingFirebaseEnvVars();
    throw new Error(
      missing.length > 0
        ? `Firebase Web SDK is missing: ${missing.join(', ')}. Add them to client/.env and restart Vite.`
        : 'Firebase Web SDK is not configured.'
    );
  }
  try {
    const provider = new GoogleAuthProvider();
    provider.addScope('profile');
    provider.addScope('email');
    provider.setCustomParameters({ prompt: 'select_account' });

    const cred = await signInWithPopup(auth, provider);
    const idToken = await cred.user.getIdToken();

    return {
      idToken,
      uid: cred.user.uid,
      name: cred.user.displayName || '',
      email: cred.user.email || '',
      photoUrl: cred.user.photoURL || '',
    };
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}

export async function firebaseLogout() {
  if (auth) {
    await signOut(auth);
  }
}
