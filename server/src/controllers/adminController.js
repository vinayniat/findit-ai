import { z } from 'zod';
import { normalizeWeights } from '../agents/matchingDetective.js';
import { getMatchingConfig } from '../agents/orchestrator.js';
import { createNotification, recordAgentLog } from '../agents/recoveryCoordinator.js';
import { AgentLog } from '../models/AgentLog.js';
import { FoundItem } from '../models/FoundItem.js';
import { LostItem } from '../models/LostItem.js';
import { Match } from '../models/Match.js';
import { RecoveryRecord } from '../models/RecoveryRecord.js';
import { VerificationRequest } from '../models/VerificationRequest.js';
import { generateHandoffCode, generateShortId } from '../utils/ids.js';

const decisionSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
  notes: z.string().trim().max(1000).optional(),
  pickupLocation: z.string().trim().max(200).optional(),
});

const recoveryStatusSchema = z.object({
  status: z.enum(['Approved for Handoff', 'Handoff Scheduled', 'Recovered', 'Rejected']),
  note: z.string().trim().max(500).optional(),
  pickupLocation: z.string().trim().max(200).optional(),
  scheduledAt: z.string().optional(),
});

const weightsSchema = z.object({
  weights: z.object({
    imageSimilarity: z.number().min(0).max(100),
    descriptionSimilarity: z.number().min(0).max(100),
    categorySimilarity: z.number().min(0).max(100),
    locationProximity: z.number().min(0).max(100),
    timestampCompatibility: z.number().min(0).max(100),
    distinctiveCharacteristics: z.number().min(0).max(100),
  }),
  minimumMatchScore: z.number().min(0).max(95).optional(),
});

export async function getAdminOverview(_req, res, next) {
  try {
    const [lostItems, foundItems, matches, verifications, recoveries, agentLogs, config] = await Promise.all([
      LostItem.find().sort({ createdAt: -1 }).limit(100).populate('reporter', 'name email department').lean(),
      FoundItem.find()
        .select('+privateDetails +privateAttributes')
        .sort({ createdAt: -1 })
        .limit(100)
        .populate('reporter', 'name email department')
        .lean(),
      Match.find()
        .sort({ confidenceScore: -1, createdAt: -1 })
        .limit(100)
        .populate('lostItem', 'reportId itemName category location')
        .populate('foundItem', 'reportId itemName category location currentItemStatus')
        .lean(),
      VerificationRequest.find()
        .sort({ createdAt: -1 })
        .limit(100)
        .populate('claimant', 'name email department')
        .populate({
          path: 'match',
          populate: [
            { path: 'lostItem', select: 'reportId itemName category' },
            { path: 'foundItem', select: 'reportId itemName category +privateDetails +privateAttributes' },
          ],
        })
        .lean(),
      RecoveryRecord.find()
        .sort({ updatedAt: -1 })
        .limit(100)
        .populate('lostItem', 'reportId itemName')
        .populate('foundItem', 'reportId itemName')
        .populate('claimant', 'name email')
        .populate('finder', 'name email')
        .lean(),
      AgentLog.find().sort({ createdAt: -1 }).limit(120).lean(),
      getMatchingConfig(),
    ]);

    return res.json({
      lostItems,
      foundItems,
      matches,
      verifications,
      recoveries,
      agentLogs,
      config,
    });
  } catch (err) {
    return next(err);
  }
}

export async function decideVerification(req, res, next) {
  try {
    const { verificationId } = req.params;
    const parsed = decisionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid decision payload', details: parsed.error.flatten().fieldErrors });
    }

    const verification = await VerificationRequest.findOne({ verificationId });
    if (!verification) {
      return res.status(404).json({ error: 'Verification request not found.' });
    }

    const match = await Match.findById(verification.match);
    const lostItem = await LostItem.findById(match.lostItem);
    const foundItem = await FoundItem.findById(match.foundItem);

    const { decision, notes = '', pickupLocation } = parsed.data;
    verification.adminDecision = {
      decision,
      reviewedBy: req.user._id,
      notes,
      reviewedAt: new Date(),
    };
    verification.status = decision === 'Approved' ? 'Verification Passed' : 'Verification Rejected';
    await verification.save();

    let recoveryRecord = await RecoveryRecord.findOne({ match: match._id });

    if (decision === 'Approved') {
      match.status = 'Verified';
      await match.save();

      if (!recoveryRecord) {
        recoveryRecord = await RecoveryRecord.create({
          recoveryId: generateShortId('REC'),
          match: match._id,
          verificationRequest: verification._id,
          lostItem: lostItem._id,
          foundItem: foundItem._id,
          claimant: verification.claimant,
          finder: foundItem.reporter,
          status: 'Approved for Handoff',
          pickupLocation: pickupLocation || foundItem.currentItemStatus || 'Campus Security Desk',
          handoffCode: generateHandoffCode(),
          approvedBy: req.user._id,
          adminNotes: notes,
          timeline: [
            {
              stage: 'Approved for Handoff',
              note: notes || 'Administrator verified ownership and authorized item handoff.',
              actorRole: 'admin',
            },
          ],
        });
      } else {
        recoveryRecord.status = 'Approved for Handoff';
        if (pickupLocation) recoveryRecord.pickupLocation = pickupLocation;
        recoveryRecord.approvedBy = req.user._id;
        recoveryRecord.adminNotes = notes;
        recoveryRecord.timeline.push({
          stage: 'Approved for Handoff',
          note: notes || 'Administrator verified ownership and authorized item handoff.',
          actorRole: 'admin',
        });
        await recoveryRecord.save();
      }

      await createNotification({
        recipientId: verification.claimant,
        type: 'RECOVERY_APPROVED',
        title: `Recovery Approved for ${lostItem.itemName}!`,
        message: `Administrator approved your claim (${verification.verificationId}). Pickup code: ${recoveryRecord.handoffCode} at ${recoveryRecord.pickupLocation}.`,
        relatedMatchId: match.matchId,
        relatedVerificationId: verification.verificationId,
        actionUrl: '/recovery',
      });

      if (foundItem.reporter.toString() !== verification.claimant.toString()) {
        await createNotification({
          recipientId: foundItem.reporter,
          type: 'RECOVERY_APPROVED',
          title: `Owner Verified for Found Item ${foundItem.reportId}`,
          message: `An administrator approved ownership for "${foundItem.itemName}". Please follow handoff instructions in Recovery Tracking.`,
          relatedMatchId: match.matchId,
          actionUrl: '/recovery',
        });
      }
    } else {
      match.status = 'Rejected';
      await match.save();
      if (lostItem.status === 'Verification In Progress') {
        lostItem.status = 'Active';
        await lostItem.save();
      }
      if (foundItem.status === 'Verification In Progress') {
        foundItem.status = 'Available';
        await foundItem.save();
      }
      if (recoveryRecord) {
        recoveryRecord.status = 'Rejected';
        recoveryRecord.adminNotes = notes;
        recoveryRecord.timeline.push({
          stage: 'Rejected',
          note: notes || 'Administrator rejected ownership claim.',
          actorRole: 'admin',
        });
        await recoveryRecord.save();
      }

      await createNotification({
        recipientId: verification.claimant,
        type: 'VERIFICATION_COMPLETED',
        title: `Verification Rejected (${verification.verificationId})`,
        message: `Your ownership verification request for match ${match.matchId} was not approved by the administrator.`,
        relatedMatchId: match.matchId,
        relatedVerificationId: verification.verificationId,
        actionUrl: `/verification/${match.matchId}`,
      });
    }

    await recordAgentLog({
      workflowRunId: generateShortId('WFL'),
      agentName: 'Recovery Coordinator',
      action: `ADMIN_DECISION_${decision.toUpperCase()}`,
      relatedMatchId: match.matchId,
      inputSummary: { verificationId, adminId: req.user._id.toString() },
      outputSummary: { decision, recoveryStatus: recoveryRecord?.status || 'None' },
    });

    return res.json({ verification, recoveryRecord });
  } catch (err) {
    return next(err);
  }
}

export async function updateRecoveryStatus(req, res, next) {
  try {
    const { recoveryId } = req.params;
    const parsed = recoveryStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid status payload', details: parsed.error.flatten().fieldErrors });
    }

    const record = await RecoveryRecord.findOne({ recoveryId });
    if (!record) {
      return res.status(404).json({ error: 'Recovery record not found.' });
    }

    record.status = parsed.data.status;
    if (parsed.data.pickupLocation) record.pickupLocation = parsed.data.pickupLocation;
    if (parsed.data.scheduledAt) record.scheduledAt = new Date(parsed.data.scheduledAt);
    if (parsed.data.status === 'Recovered') {
      record.recoveredAt = new Date();
      await Promise.all([
        LostItem.updateOne({ _id: record.lostItem }, { $set: { status: 'Recovered' } }),
        FoundItem.updateOne({ _id: record.foundItem }, { $set: { status: 'Recovered' } }),
        Match.updateOne({ _id: record.match }, { $set: { status: 'Recovered' } }),
      ]);
    }
    record.timeline.push({
      stage: parsed.data.status,
      note: parsed.data.note || `Recovery status updated to ${parsed.data.status} by administrator.`,
      actorRole: 'admin',
    });
    await record.save();

    await createNotification({
      recipientId: record.claimant,
      type: 'RECOVERY_APPROVED',
      title: `Recovery Update: ${record.status}`,
      message: `Recovery ${record.recoveryId} is now "${record.status}" (${record.pickupLocation}).`,
      actionUrl: '/recovery',
    });

    return res.json({ recovery: record });
  } catch (err) {
    return next(err);
  }
}

export async function flagOrUpdateItem(req, res, next) {
  try {
    const { type, reportId } = req.params;
    const { isSuspicious, suspiciousReason = '', status } = req.body;

    const Model = type === 'lost' ? LostItem : FoundItem;
    const item = await Model.findOne({ reportId });
    if (!item) {
      return res.status(404).json({ error: 'Item report not found.' });
    }

    if (typeof isSuspicious === 'boolean') {
      item.isSuspicious = isSuspicious;
      item.suspiciousReason = isSuspicious ? suspiciousReason || 'Flagged by administrator' : '';
      if (isSuspicious) item.status = 'Flagged';
    }
    if (status) {
      item.status = status;
    }

    await item.save();
    return res.json({ item });
  } catch (err) {
    return next(err);
  }
}

export async function updateMatchingWeights(req, res, next) {
  try {
    const parsed = weightsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid weight configuration', details: parsed.error.flatten().fieldErrors });
    }

    const normalized = normalizeWeights(parsed.data.weights);
    const config = await getMatchingConfig();
    config.weights = normalized;
    if (typeof parsed.data.minimumMatchScore === 'number') {
      config.minimumMatchScore = parsed.data.minimumMatchScore;
    }
    config.updatedBy = req.user._id;
    await config.save();

    return res.json({ config });
  } catch (err) {
    return next(err);
  }
}

export async function getAgentLogs(_req, res, next) {
  try {
    const logs = await AgentLog.find().sort({ createdAt: -1 }).limit(150).lean();
    return res.json({ logs });
  } catch (err) {
    return next(err);
  }
}
