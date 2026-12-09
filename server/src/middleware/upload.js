import multer from 'multer';
import path from 'node:path';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGES_PER_REPORT = 4;

/**
 * Verifies file magic bytes to prevent MIME-type or file-extension spoofing.
 */
export function hasValidImageMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype) || !ALLOWED_IMAGE_EXTENSIONS.includes(ext)) {
    const err = new Error('Invalid image file type. Only JPEG, PNG, and WEBP images are allowed.');
    err.statusCode = 400;
    return cb(err, false);
  }
  return cb(null, true);
};

export const uploadImagesMiddleware = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: MAX_IMAGES_PER_REPORT,
  },
});

export function validateUploadedBuffers(req, res, next) {
  const files = req.files || (req.file ? [req.file] : []);
  for (const file of files) {
    if (!hasValidImageMagicBytes(file.buffer, file.mimetype)) {
      return res.status(400).json({
        error: `File "${file.originalname}" failed image signature verification. Please upload a valid JPEG, PNG, or WEBP image.`,
      });
    }
  }
  return next();
}

/**
 * Reusable Express middleware chain for validating multipart image uploads
 * (JPEG/PNG/WebP, max 5 MB each, magic-byte verified).
 */
export function createImageUploadMiddleware(fieldName = 'images', maxCount = MAX_IMAGES_PER_REPORT) {
  return [uploadImagesMiddleware.array(fieldName, maxCount), validateUploadedBuffers];
}
