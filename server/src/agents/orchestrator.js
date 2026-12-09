import { DEFAULT_MATCH_WEIGHTS } from '../config/env.js';
import { FoundItem } from '../models/FoundItem.js';
import { LostItem } from '../models/LostItem.js';
import { SystemConfig } from '../models/SystemConfig.js';
import { generateShortId } from '../utils/ids.js';
import { runImageDetective } from './imageDetective.js';
import { runMatchingDetective } from './matchingDetective.js';
import { coordinateMatchNotifications, recordAgentLog } from './recoveryCoordinator.js';

export async function getMatchingConfig() {
  let config = await SystemConfig.findOne({ key: 'matching_weights' });
  if (!config) {
    config = await SystemConfig.create({
      key: 'matching_weights',
      weights: DEFAULT_MATCH_WEIGHTS,
      minimumMatchScore: 35,
    });
  }
  return config;
}

/**
 * Deterministic Multi-Agent Pipeline for newly reported Lost or Found items:
 *   Report -> Agent 1 (Image Detective) -> Agent 2 (Matching Detective) -> Agent 4 (Recovery Coordinator)
 */
export async function executeItemSubmissionWorkflow({ sourceType, item, imageBuffers = [] }) {
  const workflowRunId = generateShortId('WFL');
  const config = await getMatchingConfig();

  // Step 1: Agent 1 - Image Detective (if not already analyzed or if new images uploaded)
  let imageDetectiveResult;
  if (!item.aiAnalysis?.analyzedAt || imageBuffers.length > 0) {
    imageDetectiveResult = await runImageDetective({
      images: imageBuffers,
      hintText: `${item.itemName}. ${item.description}. ${item.distinctiveCharacteristics}`,
    });

    item.aiAnalysis = imageDetectiveResult.analysis;
    if (imageDetectiveResult.embedding?.length > 0) {
      item.embedding = imageDetectiveResult.embedding;
    }
    await item.save();

    await recordAgentLog({
      workflowRunId,
      agentName: 'Image Detective',
      action: `ANALYZE_${sourceType.toUpperCase()}_ITEM`,
      relatedReportId: item.reportId,
      inputSummary: {
        imageCount: imageBuffers.length,
        itemName: item.itemName,
      },
      outputSummary: {
        category: imageDetectiveResult.analysis.category,
        color: imageDetectiveResult.analysis.color,
        brand: imageDetectiveResult.analysis.brand,
        featuresCount: imageDetectiveResult.analysis.features?.length || 0,
      },
      modelUsed: imageDetectiveResult.analysis.modelUsed,
      usedFallback: imageDetectiveResult.usedFallback,
      durationMs: imageDetectiveResult.durationMs,
    });
  }

  // Step 2: Agent 2 - Matching Detective
  const matchingResult = await runMatchingDetective({
    sourceType,
    item,
    weights: config.weights,
    minScore: config.minimumMatchScore,
  });

  await recordAgentLog({
    workflowRunId,
    agentName: 'Matching Detective',
    action: `SEARCH_MATCHES_FOR_${sourceType.toUpperCase()}`,
    relatedReportId: item.reportId,
    inputSummary: {
      candidatesScanned: matchingResult.candidatesScanned,
      minScore: config.minimumMatchScore,
    },
    outputSummary: {
      matchesFound: matchingResult.matches.length,
      topConfidence: matchingResult.matches[0]?.confidenceScore ?? 0,
    },
    modelUsed: matchingResult.usedFallback ? 'weighted-heuristic-engine' : 'gemini-4-hydrogen + weighted-engine',
    usedFallback: matchingResult.usedFallback,
    durationMs: matchingResult.durationMs,
  });

  // Step 3: Agent 4 - Recovery Coordinator (Notifications for >= 50 matches)
  const lostIds = matchingResult.matches.map((m) => m.lostItem);
  const foundIds = matchingResult.matches.map((m) => m.foundItem);
  const [lostDocs, foundDocs] = await Promise.all([
    LostItem.find({ _id: { $in: lostIds } }),
    FoundItem.find({ _id: { $in: foundIds } }),
  ]);

  const lostMap = new Map(lostDocs.map((d) => [d._id.toString(), d]));
  const foundMap = new Map(foundDocs.map((d) => [d._id.toString(), d]));

  const coordResult = await coordinateMatchNotifications({
    workflowRunId,
    matches: matchingResult.matches,
    lostItemsById: lostMap,
    foundItemsById: foundMap,
  });

  return {
    workflowRunId,
    analysis: item.aiAnalysis,
    matches: matchingResult.matches,
    notificationsSent: coordResult.notificationsSent,
  };
}
