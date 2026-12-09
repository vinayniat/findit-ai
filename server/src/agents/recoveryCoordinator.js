import { AgentLog } from '../models/AgentLog.js';
import { Notification } from '../models/Notification.js';
import { RecoveryRecord } from '../models/RecoveryRecord.js';
import { User } from '../models/User.js';
import { generateHandoffCode, generateShortId } from '../utils/ids.js';

export async function recordAgentLog({
  workflowRunId,
  agentName,
  action,
  relatedReportId = '',
  relatedMatchId = '',
  inputSummary = {},
  outputSummary = {},
  modelUsed = 'deterministic-orchestrator',
  usedFallback = false,
  durationMs = 0,
  status = 'SUCCESS',
  errorMessage = '',
}) {
  try {
    return await AgentLog.create({
      logId: generateShortId('LOG'),
      workflowRunId,
      agentName,
      action,
      relatedReportId,
      relatedMatchId,
      inputSummary,
      outputSummary,
      modelUsed,
      usedFallback,
      durationMs,
      status,
      errorMessage,
    });
  } catch (err) {
    console.error('[AgentLog] Failed to record log:', err.message);
    return null;
  }
}

export async function createNotification({
  recipientId,
  type,
  title,
  message,
  relatedMatchId = '',
  relatedReportId = '',
  relatedVerificationId = '',
  actionUrl = '/notifications',
}) {
  if (!recipientId) return null;
  return Notification.create({
    notificationId: generateShortId('NTF'),
    recipient: recipientId,
    type,
    title,
    message,
    relatedMatchId,
    relatedReportId,
    relatedVerificationId,
    actionUrl,
  });
}

/**
 * AGENT 4: RECOVERY COORDINATOR
 * Coordinates notifications, tracks verification progress, creates recovery records,
 * and escalates to admins whenever human intervention is required.
 */
export async function coordinateMatchNotifications({ workflowRunId, matches = [], lostItemsById = new Map(), foundItemsById = new Map() }) {
  const startedAt = Date.now();
  let notificationsSent = 0;

  for (const match of matches) {
    if (match.confidenceScore < 50) continue;

    const lost = lostItemsById.get(match.lostItem.toString());
    const found = foundItemsById.get(match.foundItem.toString());
    if (!lost || !found) continue;

    const isStrong = match.confidenceScore >= 75;
    const type = isStrong ? 'STRONG_MATCH' : 'POTENTIAL_MATCH';

    // Privacy-safe notification to Lost item owner (never exposes finder's email/PII or private details)
    await createNotification({
      recipientId: lost.reporter,
      type,
      title: isStrong
        ? `Strong AI Match (${match.confidenceScore}%) Detected`
        : `Potential AI Match (${match.confidenceScore}%) Found`,
      message: `FindIt AI found a ${match.classification.toLowerCase()} for "${lost.itemName}" (${lost.reportId}). Review the match and complete ownership verification to proceed.`,
      relatedMatchId: match.matchId,
      relatedReportId: lost.reportId,
      actionUrl: `/matches/${match.matchId}`,
    });
    notificationsSent += 1;

    // Privacy-safe notification to Found item reporter
    if (found.reporter.toString() !== lost.reporter.toString()) {
      await createNotification({
        recipientId: found.reporter,
        type,
        title: `Match Update for Found Item ${found.reportId}`,
        message: `Your found-item submission "${found.itemName}" has a ${match.classification.toLowerCase()} (${match.confidenceScore}%). Ownership verification is required before release.`,
        relatedMatchId: match.matchId,
        relatedReportId: found.reportId,
        actionUrl: `/matches/${match.matchId}`,
      });
      notificationsSent += 1;
    }
  }

  await recordAgentLog({
    workflowRunId,
    agentName: 'Recovery Coordinator',
    action: 'DISPATCH_MATCH_NOTIFICATIONS',
    inputSummary: { matchCount: matches.length },
    outputSummary: { notificationsSent },
    durationMs: Date.now() - startedAt,
    status: 'SUCCESS',
  });

  return { notificationsSent };
}

export async function coordinateVerificationCompletion({
  workflowRunId,
  verificationRequest,
  match,
  lostItem,
  foundItem,
  evaluation,
}) {
  const startedAt = Date.now();

  // Create or update RecoveryRecord when verification passes or needs manual review
  let recoveryRecord = await RecoveryRecord.findOne({ match: match._id });
  if (!recoveryRecord && evaluation.recommendation !== 'Verification Rejected') {
    recoveryRecord = await RecoveryRecord.create({
      recoveryId: generateShortId('REC'),
      match: match._id,
      verificationRequest: verificationRequest._id,
      lostItem: lostItem._id,
      foundItem: foundItem._id,
      claimant: verificationRequest.claimant,
      finder: foundItem.reporter,
      status: 'Awaiting Admin Approval',
      pickupLocation: foundItem.currentItemStatus === 'With Finder'
        ? 'Campus Security & Lost-and-Found Desk (Supervised Handoff)'
        : foundItem.currentItemStatus,
      handoffCode: generateHandoffCode(),
      timeline: [
        {
          stage: 'Verification Submitted',
          note: `Ownership verification completed with AI score ${evaluation.overallScore}/100 (${evaluation.recommendation}).`,
          actorRole: 'user',
        },
        {
          stage: 'Awaiting Admin Approval',
          note: 'Queued for mandatory administrator sign-off before item release.',
          actorRole: 'system',
        },
      ],
    });
  }

  // Notify claimant (never exposing private answers)
  await createNotification({
    recipientId: verificationRequest.claimant,
    type: 'VERIFICATION_COMPLETED',
    title: `Verification Status: ${verificationRequest.status}`,
    message:
      evaluation.recommendation === 'Verification Passed'
        ? `Your verification responses for match ${match.matchId} passed automated screening and are awaiting administrator approval.`
        : evaluation.recommendation === 'Manual Review Required'
        ? `Your verification responses for match ${match.matchId} have been routed for administrator manual review.`
        : `Your verification responses for match ${match.matchId} did not match private records and were flagged for review.`,
    relatedMatchId: match.matchId,
    relatedVerificationId: verificationRequest.verificationId,
    actionUrl: `/verification/${match.matchId}`,
  });

  // Notify administrators when human intervention / approval is needed
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  for (const admin of admins) {
    await createNotification({
      recipientId: admin._id,
      type: 'ADMIN_INTERVENTION',
      title: `Admin Review Required: ${verificationRequest.verificationId}`,
      message: `Match ${match.matchId} (${match.confidenceScore}%) completed verification with status "${verificationRequest.status}". Final administrator approval or rejection is required.`,
      relatedMatchId: match.matchId,
      relatedVerificationId: verificationRequest.verificationId,
      actionUrl: '/admin',
    });
  }

  await recordAgentLog({
    workflowRunId,
    agentName: 'Recovery Coordinator',
    action: 'COORDINATE_VERIFICATION_OUTCOME',
    relatedMatchId: match.matchId,
    inputSummary: {
      verificationId: verificationRequest.verificationId,
      recommendation: evaluation.recommendation,
    },
    outputSummary: {
      verificationStatus: verificationRequest.status,
      recoveryId: recoveryRecord?.recoveryId || null,
      adminsNotified: admins.length,
    },
    durationMs: Date.now() - startedAt,
    status: evaluation.recommendation === 'Manual Review Required' ? 'ESCALATED' : 'SUCCESS',
  });

  return recoveryRecord;
}
