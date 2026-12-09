import { Router } from 'express';
import { getRecoveryById, listRecoveries } from '../controllers/recoveryController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listRecoveries);
router.get('/:recoveryId', getRecoveryById);

export default router;
