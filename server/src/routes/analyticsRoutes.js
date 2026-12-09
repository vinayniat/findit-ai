import { Router } from 'express';
import {
  getFullAnalytics,
  getPublicStats,
  getUserDashboard,
} from '../controllers/analyticsController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/public-stats', getPublicStats);
router.get('/dashboard', requireAuth, getUserDashboard);
router.get('/full', requireAuth, getFullAnalytics);

export default router;
