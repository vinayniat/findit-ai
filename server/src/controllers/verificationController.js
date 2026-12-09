import { z } from 'zod';
import {
  evaluateVerificationAnswers,
  generateVerificationQuestions,
} from '../agents/ownershipVerifier.js';
import {
  coordinateVerificationCompletion,
  createNotification,
  recordAgentLog,
} from '../agents/recoveryCoordinator.js';
import { FoundItem } from '../models/FoundItem.js';
import { LostItem } from '../models/LostItem.js';
import { Match } from '../models/Match.js';
import { VerificationRequest } from '../models/VerificationRequest.js';
import { generateShortId } from '../utils/ids.js';

const submitAnswersSchema = z.object({
  answers: z.record(z.string(), z.string().trim().min(1, 'Answer cannot be empty').max(1000)),
});

export async function startVerification(req, res, next) {
  try {
    const { matchId } = req.body;
    if (!matchId) {
      return res.status(400).json({ error: 'matchId is required.' });
    }

    const match = await Match.findOne({ matchId });
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const lostItem = await LostItem.findById(match.lostItem);
    const foundItem = await FoundItem.findById(match.foundItem).select('+privateDetails +privateAttributes');
    if (!lostItem || !foundItem) {
      return res.status(404).json({ error: 'Associated item reports not found.' });
    }

    // Only the lost-item owner (or admin) can initiate ownership claim
    if (req.user.role !== 'admin' && lostItem.reporter.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        error: 'Only the owner of the lost item report can initiate ownership verification.',
      });
    }

    let existing = await VerificationRequest.findOne({
      match: match._id,
      claimant: req.user._id,
    });

    if (existing) {
      return res.json({ verification: existing });
    }

    const workflowRunId = generateShortId('WFL');
    const qResult = await generateVerificationQuestions({ lostItem, foundItem });

    const verification = await VerificationRequest.create({
      verificationId: generateShortId('VER'),
      match: match._id,
      claimant: req.user._id,
      questions: qResult.questions.map((q) => ({
        questionId: q.questionId,
        prompt: q.prompt,
        category: q.category || 'Distinctive Feature',
      })),
      status: 'Verification Pending',
    });

    match.status = 'Verification In Progress';
    await match.save();
    lostItem.status = 'Verification In Progress';
    await lostItem.save();
    foundItem.status = 'Verification In Progress';
    await foundItem.save();

    await recordAgentLog({
      workflowRunId,
      agentName: 'Ownership Verification Agent',
      action: 'GENERATE_VERIFICATION_QUESTIONS',
      relatedMatchId: match.matchId,
      inputSummary: { matchId: match.matchId, category: foundItem.category },
      outputSummary: { verificationId: verification.verificationId, questionCount: verification.questions.length },
      usedFallback: qResult.usedFallback,
      durationMs: qResult.durationMs,
    });

    await createNotification({
      recipientId: req.user._id,
      type: 'VERIFICATION_REQUIRED',
      title: 'Ownership Verification Questions Ready',
      message: `Answer ${verification.questions.length} verification questions for match ${match.matchId} to prove ownership.`,
      relatedMatchId: match.matchId,
      relatedVerificationId: verification.verificationId,
      actionUrl: `/verification/${match.matchId}`,
    });

    return res.status(201).json({ verification });
  } catch (err) {
    return next(err);
  }
}

export async function listMyVerifications(req, res, next) {
  try {
    const filter = req.user.role === 'admin' ? {} : { claimant: req.user._id };
    const verifications = await VerificationRequest.find(filter)
      .sort({ createdAt: -1 })
      .populate({
        path: 'match',
        populate: [
          { path: 'lostItem', select: 'reportId itemName category images location' },
          { path: 'foundItem', select: 'reportId itemName category images location currentItemStatus' },
        ],
      })
      .populate('claimant', 'name email department')
      .lean();

    return res.json({ verifications });
  } catch (err) {
    return next(err);
  }
}

export async function getVerificationByMatch(req, res, next) {
  try {
    const { matchId } = req.params;
    const match = await Match.findOne({ matchId });
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const filter =
      req.user.role === 'admin'
        ? { match: match._id }
        : { match: match._id, claimant: req.user._id };

    const verification = await VerificationRequest.findOne(filter)
      .populate('claimant', 'name email department')
      .lean();

    if (!verification) {
      return res.status(404).json({ error: 'Verification request has not been started yet.' });
    }

    return res.json({ verification });
  } catch (err) {
    return next(err);
  }
}

export async function submitVerificationAnswers(req, res, next) {
  try {
    const { verificationId } = req.params;
    const parsed = submitAnswersSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'All verification questions require valid answers.', details: parsed.error.flatten().fieldErrors });
    }

    const verification = await VerificationRequest.findOne({ verificationId });
    if (!verification) {
      return res.status(404).json({ error: 'Verification request not found.' });
    }

    if (req.user.role !== 'admin' && verification.claimant.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const match = await Match.findById(verification.match);
    const lostItem = await LostItem.findById(match.lostItem);
    const foundItem = await FoundItem.findById(match.foundItem).select('+privateDetails +privateAttributes');

    // Mark in progress and save submitted answers
    verification.status = 'Verification In Progress';
    for (const q of verification.questions) {
      if (!parsed.data.answers[q.questionId]) {
        return res.status(400).json({ error: `Answer missing for question ${q.questionId}.` });
      }
      q.answer = parsed.data.answers[q.questionId];
    }
    verification.submittedAt = new Date();

    const workflowRunId = generateShortId('WFL');
    const evalResult = await evaluateVerificationAnswers({
      questions: verification.questions,
      answers: parsed.data.answers,
      foundItem,
    });

    const evaluation = evalResult.evaluation;
    const perQMap = new Map((evaluation.perQuestion || []).map((p) => [p.questionId, p]));
    for (const q of verification.questions) {
      const pq = perQMap.get(q.questionId);
      if (pq) {
        q.evaluationScore = pq.score;
        q.evaluationNote = pq.note;
      }
    }

    verification.aiEvaluation = {
      overallScore: evaluation.overallScore,
      recommendation: evaluation.recommendation,
      summary: evaluation.summary,
      suspiciousFlags: evaluation.suspiciousFlags || [],
      isFallback: evaluation.isFallback,
      evaluatedAt: new Date(),
    };

    // AI recommends status, never approves final legal recovery independently
    verification.status = evaluation.recommendation;
    await verification.save();

    await recordAgentLog({
      workflowRunId,
      agentName: 'Ownership Verification Agent',
      action: 'EVALUATE_VERIFICATION_ANSWERS',
      relatedMatchId: match.matchId,
      inputSummary: { verificationId: verification.verificationId, answeredCount: verification.questions.length },
      outputSummary: {
        overallScore: evaluation.overallScore,
        recommendation: evaluation.recommendation,
        suspiciousFlagsCount: evaluation.suspiciousFlags?.length || 0,
      },
      usedFallback: evalResult.usedFallback,
      durationMs: evalResult.durationMs,
      status: evaluation.recommendation === 'Manual Review Required' ? 'ESCALATED' : 'SUCCESS',
    });

    const recoveryRecord = await coordinateVerificationCompletion({
      workflowRunId,
      verificationRequest: verification,
      match,
      lostItem,
      foundItem,
      evaluation,
    });

    return res.json({
      verification,
      recoveryRecord,
    });
  } catch (err) {
    return next(err);
  }
}
