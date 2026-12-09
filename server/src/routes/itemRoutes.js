import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  analyzeItemImages,
  browseItems,
  createFoundItem,
  createLostItem,
  getCloudinaryUploadSignature,
  getItemByReportId,
  getMyItems,
  uploadItemImages,
} from '../controllers/itemController.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { createImageUploadMiddleware } from '../middleware/upload.js';

const aiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many AI analysis requests. Please wait a few minutes.' },
});

const router = Router();

router.get('/browse', optionalAuth, browseItems);
router.get('/mine', requireAuth, getMyItems);
router.post('/upload-signature', requireAuth, getCloudinaryUploadSignature);
router.post('/upload', requireAuth, ...createImageUploadMiddleware('images', 4), uploadItemImages);
router.post('/analyze-image', requireAuth, aiLimiter, ...createImageUploadMiddleware('images', 4), analyzeItemImages);
router.post('/lost', requireAuth, ...createImageUploadMiddleware('images', 4), createLostItem);
router.post('/found', requireAuth, ...createImageUploadMiddleware('images', 4), createFoundItem);
router.get('/:type/:reportId', optionalAuth, getItemByReportId);

export default router;
