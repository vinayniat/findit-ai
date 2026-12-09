import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  exchangeFirebaseSession,
  getCurrentUser,
  loginUser,
  registerUser,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

const router = Router();

router.post('/register', authLimiter, registerUser);
router.post('/login', authLimiter, loginUser);
router.post('/firebase', authLimiter, exchangeFirebaseSession);
router.get('/me', requireAuth, getCurrentUser);

export default router;
