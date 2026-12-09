import { Router } from 'express';
import {
  decideVerification,
  flagOrUpdateItem,
  getAdminOverview,
  getAgentLogs,
  updateMatchingWeights,
  updateRecoveryStatus,
} from '../controllers/adminController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireAdmin);
router.get('/overview', getAdminOverview);
router.get('/agent-logs', getAgentLogs);
router.patch('/verifications/:verificationId/decision', decideVerification);
router.patch('/recovery/:recoveryId/status', updateRecoveryStatus);
router.patch('/items/:type/:reportId/flag', flagOrUpdateItem);
router.put('/config/weights', updateMatchingWeights);

export default router;
