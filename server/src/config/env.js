import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../.env');
const serverEnvPath = path.resolve(__dirname, '../../.env');

const isTestEnv = process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';
if (!isTestEnv) {
  dotenv.config({ path: rootEnvPath });
  dotenv.config({ path: serverEnvPath, override: true });
}

export const ITEM_CATEGORIES = [
  'Electronics',
  'Identification Cards',
  'Wallets',
  'Books',
  'Bags',
  'Accessories',
  'Clothing',
  'Other',
];

export const FOUND_ITEM_STATUSES = [
  'With Finder',
  'Campus Security Desk',
  'Student Union Office',
  'Library Front Desk',
  'Department Office',
];

export const VERIFICATION_STATUSES = [
  'Verification Pending',
  'Verification In Progress',
  'Verification Passed',
  'Manual Review Required',
  'Verification Rejected',
];

export const DEFAULT_MATCH_WEIGHTS = {
  imageSimilarity: 0.30,
  descriptionSimilarity: 0.25,
  categorySimilarity: 0.15,
  locationProximity: 0.15,
  timestampCompatibility: 0.10,
  distinctiveCharacteristics: 0.05,
};

const isPlaceholder = (val) => {
  if (!val || typeof val !== 'string') return true;
  const trimmed = val.trim();
  return (
    trimmed === '' ||
    trimmed.includes('your-') ||
    trimmed.includes('<username>') ||
    trimmed.includes('YOUR_PRIVATE_KEY_HERE') ||
    trimmed.includes('replace-with-')
  );
};

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 8080,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  jwtSecret: isPlaceholder(process.env.JWT_SECRET)
    ? 'findit-ai-dev-jwt-secret-change-in-prod-2026'
    : process.env.JWT_SECRET,
  mongodbUri: isPlaceholder(process.env.MONGODB_URI) ? '' : process.env.MONGODB_URI,
  geminiApiKey: isPlaceholder(process.env.GEMINI_API_KEY) ? '' : process.env.GEMINI_API_KEY,
  geminiVisionModel: process.env.GEMINI_VISION_MODEL || 'gemini-4-hydrogen',
  geminiTextModel: process.env.GEMINI_TEXT_MODEL || 'gemini-4-hydrogen',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-2',
  firebaseProjectId: isPlaceholder(process.env.FIREBASE_PROJECT_ID) ? '' : process.env.FIREBASE_PROJECT_ID,
  firebaseClientEmail: isPlaceholder(process.env.FIREBASE_CLIENT_EMAIL) ? '' : process.env.FIREBASE_CLIENT_EMAIL,
  firebasePrivateKey: isPlaceholder(process.env.FIREBASE_PRIVATE_KEY)
    ? ''
    : process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
  firebaseStorageBucket: isPlaceholder(process.env.FIREBASE_STORAGE_BUCKET)
    ? ''
    : process.env.FIREBASE_STORAGE_BUCKET,
  cloudinaryCloudName: isPlaceholder(process.env.CLOUDINARY_CLOUD_NAME)
    ? ''
    : process.env.CLOUDINARY_CLOUD_NAME,
  cloudinaryApiKey: isPlaceholder(process.env.CLOUDINARY_API_KEY)
    ? ''
    : process.env.CLOUDINARY_API_KEY,
  cloudinaryApiSecret: isPlaceholder(process.env.CLOUDINARY_API_SECRET)
    ? ''
    : process.env.CLOUDINARY_API_SECRET,
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
};

export const getIntegrationStatus = () => ({
  database: env.mongodbUri && !env.useInMemoryDb ? 'mongodb-atlas' : 'mongodb-memory-fallback',
  gemini: env.geminiApiKey ? 'live-gemini-api' : 'dev-heuristic-fallback',
  firebaseAuth:
    env.firebaseProjectId && env.firebaseClientEmail && env.firebasePrivateKey
      ? 'firebase-admin-live'
      : 'dev-jwt-auth-fallback',
  cloudinary:
    env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret
      ? 'cloudinary-live'
      : 'local-disk-storage-fallback',
  firebaseStorage:
    env.firebaseProjectId && env.firebaseClientEmail && env.firebasePrivateKey && env.firebaseStorageBucket
      ? 'firebase-storage-live'
      : 'local-disk-storage-fallback',
});
