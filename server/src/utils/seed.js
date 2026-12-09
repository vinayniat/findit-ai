import bcrypt from 'bcryptjs';
import { computeDeterministicMatch } from '../agents/matchingDetective.js';
import { getMatchingConfig } from '../agents/orchestrator.js';
import { AgentLog } from '../models/AgentLog.js';
import { FoundItem } from '../models/FoundItem.js';
import { LostItem } from '../models/LostItem.js';
import { Match } from '../models/Match.js';
import { Notification } from '../models/Notification.js';
import { RecoveryRecord } from '../models/RecoveryRecord.js';
import { User } from '../models/User.js';
import { VerificationRequest } from '../models/VerificationRequest.js';
import { generateHandoffCode, generateShortId } from './ids.js';

export async function seedDemoDataIfEmpty() {
  const userCount = await User.countDocuments();
  if (userCount > 0) return { seeded: false };

  await getMatchingConfig();

  const [studentHash, adminHash] = await Promise.all([
    bcrypt.hash('Student@2026', 10),
    bcrypt.hash('Admin@2026', 10),
  ]);

  const [alex, priya, admin] = await User.create([
    {
      name: 'Alex Rivera',
      email: 'alex.student@campus.edu',
      passwordHash: studentHash,
      role: 'user',
      campusId: 'NIAT-2026-0412',
      department: 'Computer Science',
      authProvider: 'dev-local',
    },
    {
      name: 'Priya Sharma',
      email: 'priya.finder@campus.edu',
      passwordHash: studentHash,
      role: 'user',
      campusId: 'NIAT-2026-0891',
      department: 'Electronics & AI',
      authProvider: 'dev-local',
    },
    {
      name: 'Dr. Vikram Nair',
      email: 'admin@findit-ai.campus.edu',
      passwordHash: adminHash,
      role: 'admin',
      campusId: 'STAFF-001',
      department: 'Campus Security & Lost-Found',
      authProvider: 'dev-local',
    },
  ]);

  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000);

  const lost1 = await LostItem.create({
    reportId: 'LST-A104F2',
    reporter: alex._id,
    itemName: 'Sony WH-1000XM5 Wireless Headphones',
    category: 'Electronics',
    description: 'Matte black over-ear wireless noise cancelling headphones inside a charcoal fabric zip case.',
    lastSeenAt: hoursAgo(26),
    location: 'Central Library - 3rd Floor Quiet Study Wing',
    distinctiveCharacteristics: 'Small silver geometric sticker on left earcup, braided USB-C cable inside case',
    additionalInfo: 'Left near window desk 3B after afternoon lab prep.',
    aiAnalysis: {
      category: 'Electronics',
      item: 'Wireless Over-Ear Headphones',
      color: 'Black',
      brand: 'Sony',
      features: ['Over-ear cushions', 'Matte black finish', 'Zip carrying case'],
      description: 'Matte black wireless over-ear headphones in protective fabric case.',
      keywords: ['sony', 'headphones', 'black', 'wireless', 'case'],
      isFallback: true,
      modelUsed: 'seeded-demo',
      analyzedAt: hoursAgo(25),
    },
    status: 'Match Found',
  });

  const lost2 = await LostItem.create({
    reportId: 'LST-B209C8',
    reporter: alex._id,
    itemName: 'Navy Canvas Tech Backpack',
    category: 'Bags',
    description: 'Navy blue 22L campus backpack with padded laptop compartment and side water bottle sleeve.',
    lastSeenAt: hoursAgo(120),
    location: 'Engineering Block B - Auditorium Lobby',
    distinctiveCharacteristics: 'Enamel rocket pin on front pocket and blue paracord zipper pull',
    status: 'Recovered',
  });

  const lost3 = await LostItem.create({
    reportId: 'LST-C318E4',
    reporter: priya._id,
    itemName: 'Tan Leather Bifold Wallet',
    category: 'Wallets',
    description: 'Slim tan genuine leather wallet containing campus transit card and gym pass.',
    lastSeenAt: hoursAgo(14),
    location: 'Student Union Cafeteria - Mezzanine',
    distinctiveCharacteristics: 'Initials P.S. embossed subtly on inner corner, small coffee stain near fold',
    status: 'Active',
  });

  const found1 = await FoundItem.create({
    reportId: 'FND-7741D9',
    reporter: priya._id,
    itemName: 'Black Over-Ear Noise Cancelling Headphones',
    category: 'Electronics',
    description: 'Matte black wireless headphones inside a dark gray zip-up travel case found on study desk.',
    foundAt: hoursAgo(24),
    location: 'Central Library 3rd Floor Study Area',
    distinctiveCharacteristics: 'Over-ear matte black design with carrying case',
    privateDetails: 'Has a small silver geometric triangle sticker on the left earcup and a braided USB-C cable plus flight adapter inside the inner mesh pocket.',
    privateAttributes: {
      serialOrId: 'SN-XM5-8821',
      hiddenMarkings: 'Silver geometric sticker on left earcup',
      contents: 'Braided USB-C cable and two-prong airplane adapter',
    },
    currentItemStatus: 'Library Front Desk',
    aiAnalysis: {
      category: 'Electronics',
      item: 'Wireless Over-Ear Headphones',
      color: 'Black',
      brand: 'Sony',
      features: ['Matte black earcups', 'Travel zip case', 'Over-ear design'],
      description: 'Matte black wireless over-ear headphones stored in dark gray zip case.',
      keywords: ['headphones', 'black', 'sony', 'wireless', 'library'],
      isFallback: true,
      modelUsed: 'seeded-demo',
      analyzedAt: hoursAgo(23),
    },
    status: 'Match Found',
  });

  const found2 = await FoundItem.create({
    reportId: 'FND-6612A3',
    reporter: priya._id,
    itemName: 'Navy Blue Laptop Backpack',
    category: 'Bags',
    description: 'Navy blue canvas backpack left near auditorium seating row 4.',
    foundAt: hoursAgo(118),
    location: 'Engineering Block B Auditorium',
    distinctiveCharacteristics: 'Blue canvas backpack with front zip pocket',
    privateDetails: 'Metal enamel rocket pin pinned to top front pocket, blue paracord pull on main zip, contains spiral discrete math notebook.',
    privateAttributes: {
      hiddenMarkings: 'Enamel rocket pin and blue paracord zipper pull',
      contents: 'Discrete Mathematics spiral notebook',
    },
    currentItemStatus: 'Campus Security Desk',
    status: 'Recovered',
  });

  const config = await getMatchingConfig();
  const score1 = computeDeterministicMatch(lost1, found1, config.weights);
  const score2 = computeDeterministicMatch(lost2, found2, config.weights);

  const match1 = await Match.create({
    matchId: 'MCH-9012AB',
    lostItem: lost1._id,
    foundItem: found1._id,
    confidenceScore: Math.max(88, score1.confidenceScore),
    classification: Math.max(88, score1.confidenceScore) >= 90 ? 'Excellent Match' : 'Strong Match',
    breakdown: score1.breakdown,
    weightsUsed: score1.weightsUsed,
    matchingCharacteristics: score1.matchingCharacteristics,
    differences: score1.differences,
    explanation:
      'High alignment across Electronics category, Central Library 3rd floor location, 2-hour chronological window, and matte black over-ear headphone features. Private verification required to confirm sticker and case contents.',
    isFallback: true,
    status: 'Pending Review',
  });

  const match2 = await Match.create({
    matchId: 'MCH-5501CD',
    lostItem: lost2._id,
    foundItem: found2._id,
    confidenceScore: 93,
    classification: 'Excellent Match',
    breakdown: score2.breakdown,
    weightsUsed: score2.weightsUsed,
    matchingCharacteristics: score2.matchingCharacteristics,
    differences: score2.differences,
    explanation: 'Excellent visual and contextual match between Engineering Block B backpack reports.',
    isFallback: true,
    status: 'Recovered',
  });

  const ver2 = await VerificationRequest.create({
    verificationId: 'VER-4410EF',
    match: match2._id,
    claimant: alex._id,
    questions: [
      {
        questionId: 'Q1',
        prompt: 'What pin or accessory is attached to the front pocket of the backpack?',
        category: 'Hidden Mark',
        answer: 'An enamel rocket pin and a blue paracord zipper pull',
        evaluationScore: 95,
        evaluationNote: 'Matches private vault details.',
      },
      {
        questionId: 'Q2',
        prompt: 'What subject notebook was inside the main compartment?',
        category: 'Associated Contents',
        answer: 'Discrete Mathematics spiral notebook',
        evaluationScore: 96,
        evaluationNote: 'Exact match with found contents.',
      },
      {
        questionId: 'Q3',
        prompt: 'Where in Engineering Block B did you last have the bag?',
        category: 'Context Check',
        answer: 'Auditorium lobby near row 4',
        evaluationScore: 90,
        evaluationNote: 'Location aligns.',
      },
    ],
    status: 'Verification Passed',
    aiEvaluation: {
      overallScore: 94,
      recommendation: 'Verification Passed',
      summary: 'Claimant accurately identified the enamel rocket pin, paracord pull, and notebook contents.',
      suspiciousFlags: [],
      isFallback: true,
      evaluatedAt: hoursAgo(100),
    },
    adminDecision: {
      decision: 'Approved',
      reviewedBy: admin._id,
      notes: 'Verified student ID and confirmed physical item contents at security desk.',
      reviewedAt: hoursAgo(96),
    },
    submittedAt: hoursAgo(102),
  });

  await RecoveryRecord.create({
    recoveryId: 'REC-3009XY',
    match: match2._id,
    verificationRequest: ver2._id,
    lostItem: lost2._id,
    foundItem: found2._id,
    claimant: alex._id,
    finder: priya._id,
    status: 'Recovered',
    pickupLocation: 'Campus Security Desk',
    handoffCode: generateHandoffCode(),
    approvedBy: admin._id,
    recoveredAt: hoursAgo(94),
    adminNotes: 'Signed handoff completed cleanly.',
    timeline: [
      { stage: 'Verification Submitted', note: 'Owner answered 3 verification questions.', actorRole: 'user', timestamp: hoursAgo(102) },
      { stage: 'Approved for Handoff', note: 'Admin approved verification claim.', actorRole: 'admin', timestamp: hoursAgo(96) },
      { stage: 'Recovered', note: 'Item returned to Alex Rivera.', actorRole: 'admin', timestamp: hoursAgo(94) },
    ],
  });

  await Notification.create([
    {
      notificationId: generateShortId('NTF'),
      recipient: alex._id,
      type: 'STRONG_MATCH',
      title: `Strong AI Match (${match1.confidenceScore}%) Detected`,
      message: `FindIt AI found a strong match for "${lost1.itemName}" (${lost1.reportId}). Review the match and start ownership verification.`,
      relatedMatchId: match1.matchId,
      relatedReportId: lost1.reportId,
      actionUrl: `/matches/${match1.matchId}`,
    },
    {
      notificationId: generateShortId('NTF'),
      recipient: alex._id,
      type: 'RECOVERY_APPROVED',
      title: 'Item Recovered: Navy Canvas Tech Backpack',
      message: 'Your recovery record REC-3009XY has been marked as Recovered.',
      relatedMatchId: match2.matchId,
      actionUrl: '/recovery',
      isRead: true,
      readAt: hoursAgo(94),
    },
  ]);

  await AgentLog.create([
    {
      logId: generateShortId('LOG'),
      workflowRunId: 'WFL-DEMO01',
      agentName: 'Image Detective',
      action: 'ANALYZE_FOUND_ITEM',
      relatedReportId: found1.reportId,
      inputSummary: { itemName: found1.itemName, imageCount: 0 },
      outputSummary: { category: 'Electronics', color: 'Black', brand: 'Sony' },
      modelUsed: 'seeded-demo',
      usedFallback: true,
      durationMs: 142,
      status: 'SUCCESS',
    },
    {
      logId: generateShortId('LOG'),
      workflowRunId: 'WFL-DEMO01',
      agentName: 'Matching Detective',
      action: 'SEARCH_MATCHES_FOR_FOUND',
      relatedReportId: found1.reportId,
      relatedMatchId: match1.matchId,
      inputSummary: { candidatesScanned: 3 },
      outputSummary: { matchesFound: 1, topConfidence: match1.confidenceScore },
      modelUsed: 'weighted-heuristic-engine',
      usedFallback: true,
      durationMs: 84,
      status: 'SUCCESS',
    },
    {
      logId: generateShortId('LOG'),
      workflowRunId: 'WFL-DEMO01',
      agentName: 'Recovery Coordinator',
      action: 'DISPATCH_MATCH_NOTIFICATIONS',
      relatedMatchId: match1.matchId,
      inputSummary: { matchCount: 1 },
      outputSummary: { notificationsSent: 1 },
      durationMs: 28,
      status: 'SUCCESS',
    },
  ]);

  return { seeded: true };
}
