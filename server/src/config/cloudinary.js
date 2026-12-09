import { v2 as cloudinary } from 'cloudinary';
import path from 'node:path';
import { Readable } from 'node:stream';
import './env.js';

const isValidEnvValue = (val) =>
  Boolean(val) &&
  typeof val === 'string' &&
  val.trim() !== '' &&
  !val.includes('your-');

export function syncCloudinaryConfig() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME?.trim(),
    api_key: process.env.CLOUDINARY_API_KEY?.trim(),
    api_secret: process.env.CLOUDINARY_API_SECRET?.trim(),
    secure: true,
  });
}

syncCloudinaryConfig();

export function isCloudinaryConfigured() {
  return (
    isValidEnvValue(process.env.CLOUDINARY_CLOUD_NAME) &&
    isValidEnvValue(process.env.CLOUDINARY_API_KEY) &&
    isValidEnvValue(process.env.CLOUDINARY_API_SECRET)
  );
}

function sanitizeFilenameBase(originalName = 'image') {
  const parsed = path.parse(String(originalName)).name || 'item';
  return parsed.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'item';
}

export function sanitizeCloudinaryErrorMessage(err) {
  const raw = err?.error?.message || err?.message || 'Unknown cloud storage error';
  let msg = String(raw);
  for (const secret of [
    process.env.CLOUDINARY_API_SECRET,
    process.env.CLOUDINARY_API_KEY,
    process.env.CLOUDINARY_CLOUD_NAME,
  ]) {
    if (secret && secret.trim().length >= 4) {
      msg = msg.split(secret.trim()).join('[REDACTED]');
    }
  }
  return msg.slice(0, 240);
}

function isTransientUploadError(err) {
  const code = err?.http_code || err?.error?.http_code;
  const netCode = err?.code || '';
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === 499 ||
    code === 503 ||
    netCode === 'ETIMEDOUT' ||
    netCode === 'ECONNRESET' ||
    netCode === 'ESOCKETTIMEDOUT' ||
    msg.includes('timeout')
  );
}

function attemptCloudinaryStreamUpload(buffer, uploadOptions) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err, result) => {
      if (settled) return;
      settled = true;
      if (err) return reject(err);
      return resolve(result);
    };

    const stream = cloudinary.uploader.upload_stream(uploadOptions, (error, result) => {
      if (error) return finish(error);
      if (!result?.secure_url || !result?.public_id) {
        return finish(new Error('Cloudinary returned an incomplete upload response.'));
      }
      return finish(null, result);
    });

    stream.on('error', (streamErr) => finish(streamErr));

    const readable = Readable.from(buffer);
    readable.on('error', (readErr) => finish(readErr));
    readable.pipe(stream);
  });
}

/**
 * Streams an in-memory image buffer directly to Cloudinary with sanitized metadata,
 * stream error handling, one automatic transient-timeout retry, and safe error messages.
 */
export async function uploadBufferToCloudinary(
  buffer,
  { folder = 'findit-ai/items', originalName = 'image' } = {}
) {
  if (!isCloudinaryConfigured()) {
    const err = new Error('Cloudinary is not configured.');
    err.statusCode = 500;
    throw err;
  }

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    const err = new Error('Uploaded image buffer is empty or invalid.');
    err.statusCode = 400;
    throw err;
  }

  syncCloudinaryConfig();

  const safeBase = sanitizeFilenameBase(originalName);
  const uploadOptions = {
    folder,
    resource_type: 'image',
    use_filename: true,
    unique_filename: true,
    filename_override: safeBase,
    timeout: 60000,
  };

  let lastError;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const result = await attemptCloudinaryStreamUpload(buffer, uploadOptions);
      return {
        url: result.secure_url,
        publicId: result.public_id,
        storagePath: result.public_id,
        provider: 'cloudinary',
      };
    } catch (err) {
      lastError = err;
      if (attempt < 2 && isTransientUploadError(err)) {
        continue;
      }
      break;
    }
  }

  const rawHttpCode = lastError?.http_code || lastError?.error?.http_code;
  const safeDetail = sanitizeCloudinaryErrorMessage(lastError);
  const safeErr = new Error(`Cloudinary upload failed: ${safeDetail}`);
  if (rawHttpCode === 499 || lastError?.code === 'ETIMEDOUT') {
    safeErr.statusCode = 504;
  } else if (rawHttpCode >= 400 && rawHttpCode < 500) {
    safeErr.statusCode = rawHttpCode;
  } else {
    safeErr.statusCode = 502;
  }
  throw safeErr;
}

/**
 * Generates a short-lived signed upload payload so browsers can upload images
 * directly to Cloudinary without exceeding Vercel's 4.5 MB serverless body limit.
 * Never exposes CLOUDINARY_API_SECRET.
 */
export function generateCloudinaryUploadSignature({ folder = 'lost-items' } = {}) {
  if (!isCloudinaryConfigured()) {
    const err = new Error('Cloudinary is not configured.');
    err.statusCode = 503;
    throw err;
  }

  syncCloudinaryConfig();

  const allowedFolder = folder === 'found-items' ? 'findit-ai/found-items' : 'findit-ai/lost-items';
  const timestamp = Math.round(Date.now() / 1000);
  const paramsToSign = {
    folder: allowedFolder,
    timestamp,
  };

  const signature = cloudinary.utils.api_sign_request(
    paramsToSign,
    process.env.CLOUDINARY_API_SECRET.trim()
  );

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME.trim();
  return {
    timestamp,
    signature,
    apiKey: process.env.CLOUDINARY_API_KEY.trim(),
    cloudName,
    folder: allowedFolder,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
  };
}

export default cloudinary;
