import { Router } from 'express';
import {
  getMatchById,
  listMatches,
  recomputeMatchesForReport,
} from '../controllers/matchController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listMatches);
router.get('/:matchId', getMatchById);
router.post('/recompute', recomputeMatchesForReport);

export default router;
