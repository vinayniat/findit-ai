import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCloudinaryConfigured, uploadBufferToCloudinary } from '../config/cloudinary.js';
import { isFirebaseStorageEnabled, uploadBufferToFirebaseStorage } from '../config/firebase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LOCAL_UPLOADS_DIR =
  process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV)
    ? '/tmp/findit-uploads'
    : path.resolve(__dirname, '../../uploads');

export async function saveUploadedImages(files = [], folder = 'items', uploadedBy = undefined) {
  if (!Array.isArray(files) || files.length === 0) {
    return [];
  }

  const results = [];

  for (const file of files) {
    if (isCloudinaryConfigured()) {
      const uploaded = await uploadBufferToCloudinary(file.buffer, {
        folder: `findit-ai/${folder}`,
        originalName: file.originalname,
      });
      results.push({
        url: uploaded.url,
        publicId: uploaded.publicId,
        storagePath: uploaded.storagePath,
        mimeType: file.mimetype,
        size: file.size,
        provider: 'cloudinary',
        ...(uploadedBy ? { uploadedBy } : {}),
        isPublic: true,
      });
    } else if (isFirebaseStorageEnabled()) {
      const uploaded = await uploadBufferToFirebaseStorage(
        file.buffer,
        file.originalname,
        file.mimetype,
        folder
      );
      results.push({
        url: uploaded.url,
        publicId: '',
        storagePath: uploaded.storagePath,
        mimeType: file.mimetype,
        size: file.size,
        provider: 'firebase-storage',
        ...(uploadedBy ? { uploadedBy } : {}),
        isPublic: true,
      });
    } else {
      await fs.mkdir(LOCAL_UPLOADS_DIR, { recursive: true });
      const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
      const safeFilename = `${Date.now()}-${crypto.randomUUID()}${ext}`;
      const diskPath = path.join(LOCAL_UPLOADS_DIR, safeFilename);
      await fs.writeFile(diskPath, file.buffer);
      results.push({
        url: `/uploads/${safeFilename}`,
        publicId: '',
        storagePath: safeFilename,
        mimeType: file.mimetype,
        size: file.size,
        provider: 'local-disk',
        ...(uploadedBy ? { uploadedBy } : {}),
        isPublic: true,
      });
    }
  }

  return results;
}
