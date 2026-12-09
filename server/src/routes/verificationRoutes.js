import { Router } from 'express';
import {
  getVerificationByMatch,
  listMyVerifications,
  startVerification,
  submitVerificationAnswers,
} from '../controllers/verificationController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listMyVerifications);
router.post('/start', startVerification);
router.get('/match/:matchId', getVerificationByMatch);
router.post('/:verificationId/submit', submitVerificationAnswers);

export default router;
