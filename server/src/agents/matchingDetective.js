import { DEFAULT_MATCH_WEIGHTS, env } from '../config/env.js';
import { FoundItem } from '../models/FoundItem.js';
import { LostItem } from '../models/LostItem.js';
import { Match } from '../models/Match.js';
import { generateStructuredJson } from '../services/geminiService.js';
import { generateShortId } from '../utils/ids.js';

const CAMPUS_ZONES = [
  { zone: 'library', keywords: ['library', 'reading room', 'study hall', 'archives'] },
  { zone: 'engineering', keywords: ['engineering', 'cs', 'computer', 'lab', 'tech', 'innovation', 'auditorium'] },
  { zone: 'student_center', keywords: ['student union', 'cafeteria', 'canteen', 'food court', 'quad', 'lounge', 'commons'] },
  { zone: 'sports', keywords: ['gym', 'stadium', 'field', 'court', 'sports', 'pool', 'fitness'] },
  { zone: 'hostel', keywords: ['dorm', 'hostel', 'residence', 'apartment', 'housing'] },
  { zone: 'transit', keywords: ['bus', 'parking', 'shuttle', 'gate', 'entrance', 'station'] },
];

const RELATED_CATEGORIES = {
  Electronics: ['Accessories'],
  Accessories: ['Electronics', 'Bags', 'Wallets', 'Clothing'],
  Wallets: ['Identification Cards', 'Bags', 'Accessories'],
  'Identification Cards': ['Wallets'],
  Bags: ['Accessories', 'Clothing'],
  Books: ['Bags'],
  Clothing: ['Bags', 'Accessories'],
  Other: [],
};

export function normalizeWeights(rawWeights = {}) {
  const merged = {
    imageSimilarity: Number(rawWeights.imageSimilarity ?? DEFAULT_MATCH_WEIGHTS.imageSimilarity),
    descriptionSimilarity: Number(rawWeights.descriptionSimilarity ?? DEFAULT_MATCH_WEIGHTS.descriptionSimilarity),
    categorySimilarity: Number(rawWeights.categorySimilarity ?? DEFAULT_MATCH_WEIGHTS.categorySimilarity),
    locationProximity: Number(rawWeights.locationProximity ?? DEFAULT_MATCH_WEIGHTS.locationProximity),
    timestampCompatibility: Number(rawWeights.timestampCompatibility ?? DEFAULT_MATCH_WEIGHTS.timestampCompatibility),
    distinctiveCharacteristics: Number(
      rawWeights.distinctiveCharacteristics ?? DEFAULT_MATCH_WEIGHTS.distinctiveCharacteristics
    ),
  };

  const sum = Object.values(merged).reduce((acc, v) => acc + (Number.isFinite(v) && v >= 0 ? v : 0), 0);
  if (sum <= 0) return { ...DEFAULT_MATCH_WEIGHTS };

  return Object.fromEntries(
    Object.entries(merged).map(([k, v]) => [k, Number(((Math.max(0, v) / sum)).toFixed(4))])
  );
}

export function classifyConfidence(score) {
  if (score >= 90) return 'Excellent Match';
  if (score >= 75) return 'Strong Match';
  if (score >= 50) return 'Possible Match';
  return 'Low Confidence';
}

function tokenize(text = '') {
  return new Set(
    String(text)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2)
  );
}

function jaccardPercent(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : (intersection / union) * 100;
}

export function cosineSimilarityPercent(vecA = [], vecB = []) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return null;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i += 1) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return null;
  const cosine = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  // Map cosine similarity [-1..1] -> [0..100] emphasizing positive alignment
  return Math.max(0, Math.min(100, Math.round(((cosine + 1) / 2) * 100)));
}

function detectZone(location = '') {
  const lower = location.toLowerCase();
  for (const entry of CAMPUS_ZONES) {
    if (entry.keywords.some((k) => lower.includes(k))) return entry.zone;
  }
  return '';
}

function scoreCategory(catA, catB) {
  if (catA === catB) return 100;
  if (RELATED_CATEGORIES[catA]?.includes(catB)) return 55;
  return 10;
}

function scoreLocation(locA = '', locB = '') {
  const a = locA.trim().toLowerCase();
  const b = locB.trim().toLowerCase();
  if (!a || !b) return 30;
  if (a === b) return 100;
  if (a.includes(b) || b.includes(a)) return 88;

  const zoneA = detectZone(a);
  const zoneB = detectZone(b);
  const tokenScore = jaccardPercent(tokenize(a), tokenize(b));

  if (zoneA && zoneB && zoneA === zoneB) {
    return Math.max(76, Math.round(70 + tokenScore * 0.3));
  }
  return Math.round(Math.min(70, tokenScore * 0.9 + 15));
}

function scoreTimestamp(lastSeenAt, foundAt) {
  if (!lastSeenAt || !foundAt) return 50;
  const lostMs = new Date(lastSeenAt).getTime();
  const foundMs = new Date(foundAt).getTime();
  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) return 50;

  const diffHours = (foundMs - lostMs) / (1000 * 60 * 60);
  // Found after lost within 24h = highest compatibility
  if (diffHours >= -2 && diffHours <= 24) return 100;
  if (diffHours > 24 && diffHours <= 72) return 88;
  if (diffHours > 72 && diffHours <= 168) return 72;
  if (diffHours > 168 && diffHours <= 720) return 52;
  if (diffHours > 720) return 30;
  // Found significantly BEFORE lost date (suspicious / unlikely)
  if (diffHours < -24) return 10;
  return 65;
}

function scoreVisualAndImage(lostItem, foundItem) {
  const embeddingSim = cosineSimilarityPercent(lostItem.embedding, foundItem.embedding);

  const lostAi = lostItem.aiAnalysis || {};
  const foundAi = foundItem.aiAnalysis || {};
  const lostTokens = tokenize(
    `${lostAi.item || ''} ${lostAi.color || ''} ${lostAi.brand || ''} ${(lostAi.features || []).join(' ')} ${(lostAi.keywords || []).join(' ')}`
  );
  const foundTokens = tokenize(
    `${foundAi.item || ''} ${foundAi.color || ''} ${foundAi.brand || ''} ${(foundAi.features || []).join(' ')} ${(foundAi.keywords || []).join(' ')}`
  );

  const attrOverlap = jaccardPercent(lostTokens, foundTokens);
  const colorBonus =
    lostAi.color &&
    foundAi.color &&
    lostAi.color.toLowerCase() !== 'unknown' &&
    lostAi.color.toLowerCase().includes(foundAi.color.toLowerCase())
      ? 20
      : 0;

  const heuristicVisual = Math.min(100, Math.round(attrOverlap * 0.8 + colorBonus + 15));

  if (embeddingSim !== null) {
    return Math.round(embeddingSim * 0.65 + heuristicVisual * 0.35);
  }
  if ((lostItem.images?.length || 0) === 0 && (foundItem.images?.length || 0) === 0) {
    // Neither has images: rely on structured visual cues with neutral baseline
    return Math.min(85, Math.max(35, heuristicVisual));
  }
  return heuristicVisual;
}

function scoreDescription(lostItem, foundItem) {
  const tokensA = tokenize(`${lostItem.itemName} ${lostItem.description} ${lostItem.aiAnalysis?.description || ''}`);
  const tokensB = tokenize(`${foundItem.itemName} ${foundItem.description} ${foundItem.aiAnalysis?.description || ''}`);
  const jaccard = jaccardPercent(tokensA, tokensB);

  const embeddingSim = cosineSimilarityPercent(lostItem.embedding, foundItem.embedding);
  if (embeddingSim !== null) {
    return Math.round(embeddingSim * 0.55 + Math.min(100, jaccard * 1.4) * 0.45);
  }
  return Math.round(Math.min(100, jaccard * 1.6 + 15));
}

function scoreDistinctive(lostItem, foundItem) {
  const tokensA = tokenize(
    `${lostItem.distinctiveCharacteristics || ''} ${lostItem.aiAnalysis?.brand || ''} ${lostItem.aiAnalysis?.color || ''}`
  );
  const tokensB = tokenize(
    `${foundItem.distinctiveCharacteristics || ''} ${foundItem.aiAnalysis?.brand || ''} ${foundItem.aiAnalysis?.color || ''}`
  );
  const overlap = jaccardPercent(tokensA, tokensB);
  return Math.round(Math.min(100, overlap * 1.7 + 15));
}

/**
 * Pure deterministic scoring calculator across the 6 required weighted dimensions.
 */
export function computeDeterministicMatch(lostItem, foundItem, rawWeights = DEFAULT_MATCH_WEIGHTS) {
  const weights = normalizeWeights(rawWeights);

  const breakdown = {
    imageSimilarity: Math.round(scoreVisualAndImage(lostItem, foundItem)),
    descriptionSimilarity: Math.round(scoreDescription(lostItem, foundItem)),
    categorySimilarity: Math.round(scoreCategory(lostItem.category, foundItem.category)),
    locationProximity: Math.round(scoreLocation(lostItem.location, foundItem.location)),
    timestampCompatibility: Math.round(scoreTimestamp(lostItem.lastSeenAt, foundItem.foundAt)),
    distinctiveCharacteristics: Math.round(scoreDistinctive(lostItem, foundItem)),
  };

  const weighted =
    breakdown.imageSimilarity * weights.imageSimilarity +
    breakdown.descriptionSimilarity * weights.descriptionSimilarity +
    breakdown.categorySimilarity * weights.categorySimilarity +
    breakdown.locationProximity * weights.locationProximity +
    breakdown.timestampCompatibility * weights.timestampCompatibility +
    breakdown.distinctiveCharacteristics * weights.distinctiveCharacteristics;

  const confidenceScore = Math.max(0, Math.min(100, Math.round(weighted)));
  const classification = classifyConfidence(confidenceScore);

  const matchingCharacteristics = [];
  const differences = [];

  if (breakdown.categorySimilarity >= 90) {
    matchingCharacteristics.push(`Same category (${lostItem.category})`);
  } else {
    differences.push(`Category differs: Lost "${lostItem.category}" vs Found "${foundItem.category}"`);
  }

  if (breakdown.locationProximity >= 75) {
    matchingCharacteristics.push(`Close campus location (${lostItem.location} / ${foundItem.location})`);
  } else {
    differences.push(`Different locations: "${lostItem.location}" vs "${foundItem.location}"`);
  }

  if (breakdown.timestampCompatibility >= 80) {
    matchingCharacteristics.push('Found timestamp aligns chronologically with last-seen time');
  } else if (breakdown.timestampCompatibility <= 35) {
    differences.push('Timeline gap or chronological mismatch between lost and found timestamps');
  }

  const lostTokens = tokenize(`${lostItem.itemName} ${lostItem.description} ${lostItem.distinctiveCharacteristics}`);
  const foundTokens = tokenize(`${foundItem.itemName} ${foundItem.description} ${foundItem.distinctiveCharacteristics}`);
  const sharedWords = Array.from(lostTokens).filter((w) => foundTokens.has(w) && w.length >= 4).slice(0, 6);
  if (sharedWords.length > 0) {
    matchingCharacteristics.push(`Shared descriptive terms: ${sharedWords.join(', ')}`);
  }

  if (
    lostItem.aiAnalysis?.color &&
    foundItem.aiAnalysis?.color &&
    lostItem.aiAnalysis.color !== 'Unknown' &&
    foundItem.aiAnalysis.color !== 'Unknown'
  ) {
    if (lostItem.aiAnalysis.color.toLowerCase() === foundItem.aiAnalysis.color.toLowerCase()) {
      matchingCharacteristics.push(`Matching visual color (${lostItem.aiAnalysis.color})`);
    } else {
      differences.push(
        `Visual color difference: "${lostItem.aiAnalysis.color}" vs "${foundItem.aiAnalysis.color}"`
      );
    }
  }

  if (matchingCharacteristics.length === 0) {
    matchingCharacteristics.push('Partial contextual overlap across item reports');
  }
  if (differences.length === 0) {
    differences.push('No major public attribute conflicts detected; private verification still required');
  }

  const explanation = `Weighted multi-signal score is ${confidenceScore}/100 (${classification}). Key drivers: category (${breakdown.categorySimilarity}%), description (${breakdown.descriptionSimilarity}%), location (${breakdown.locationProximity}%), and visual cues (${breakdown.imageSimilarity}%). Ownership verification is required before confirmation.`;

  return {
    confidenceScore,
    classification,
    breakdown,
    weightsUsed: weights,
    matchingCharacteristics,
    differences,
    explanation,
  };
}

const MATCH_EXPLANATION_SCHEMA = {
  type: 'object',
  properties: {
    semanticAlignmentAdjustment: {
      type: 'number',
      description: 'Score from 0 to 100 representing true semantic & visual equivalence between the two items.',
    },
    matchingCharacteristics: {
      type: 'array',
      items: { type: 'string' },
    },
    differences: {
      type: 'array',
      items: { type: 'string' },
    },
    explanation: {
      type: 'string',
      description: 'Clear 2-3 sentence explanation of why the items may match and what needs verification. Never claim confirmed ownership.',
    },
  },
  required: ['semanticAlignmentAdjustment', 'matchingCharacteristics', 'differences', 'explanation'],
};

/**
 * AGENT 2: MATCHING DETECTIVE
 * Compares a newly submitted item against active opposite-type reports,
 * blends deterministic weighted scoring with Gemini semantic verification, and persists Match records.
 */
export async function runMatchingDetective({ sourceType, item, weights, minScore = 35 }) {
  const startedAt = Date.now();
  const normalizedWeights = normalizeWeights(weights);

  const candidates =
    sourceType === 'lost'
      ? await FoundItem.find({ status: { $in: ['Available', 'Match Found'] } }).select('+embedding')
      : await LostItem.find({ status: { $in: ['Active', 'Match Found'] } }).select('+embedding');

  const scoredCandidates = [];
  for (const candidate of candidates) {
    const lostItem = sourceType === 'lost' ? item : candidate;
    const foundItem = sourceType === 'found' ? item : candidate;
    const baseResult = computeDeterministicMatch(lostItem, foundItem, normalizedWeights);
    if (baseResult.confidenceScore >= minScore) {
      scoredCandidates.push({ lostItem, foundItem, baseResult });
    }
  }

  scoredCandidates.sort((a, b) => b.baseResult.confidenceScore - a.baseResult.confidenceScore);

  const MAX_GEMINI_CANDIDATES = 3;
  let anyGeminiUsed = false;

  const evaluatedResults = await Promise.all(
    scoredCandidates.map(async ({ lostItem, foundItem, baseResult }, idx) => {
      let finalResult = { ...baseResult, isFallback: true };

      // Enhance top 3 qualifying candidates concurrently with Gemini semantic comparison
      if (env.geminiApiKey && idx < MAX_GEMINI_CANDIDATES && baseResult.confidenceScore >= 40) {
        const prompt = [
          'Compare this Lost Item report and public Found Item report.',
          'Do NOT assume ownership is confirmed; highlight observable similarities, discrepancies, and what should be verified.',
          '',
          `LOST ITEM: ${lostItem.itemName} (${lostItem.category})`,
          `Description: ${lostItem.description}`,
          `Location: ${lostItem.location} | Last Seen: ${new Date(lostItem.lastSeenAt).toISOString()}`,
          `Distinctive: ${lostItem.distinctiveCharacteristics}`,
          `AI Visual Summary: ${JSON.stringify(lostItem.aiAnalysis || {})}`,
          '',
          `FOUND ITEM: ${foundItem.itemName} (${foundItem.category})`,
          `Description: ${foundItem.description}`,
          `Location: ${foundItem.location} | Found At: ${new Date(foundItem.foundAt).toISOString()}`,
          `Public Characteristics: ${foundItem.distinctiveCharacteristics}`,
          `AI Visual Summary: ${JSON.stringify(foundItem.aiAnalysis || {})}`,
        ].join('\n');

        const geminiRes = await generateStructuredJson({
          model: env.geminiTextModel,
          systemInstruction:
            'You are Agent 2 (Matching Detective) for FindIt AI. Evaluate semantic similarity objectively without claiming confirmed ownership.',
          input: prompt,
          schema: MATCH_EXPLANATION_SCHEMA,
          timeoutMs: 8000,
        });

        if (geminiRes.ok && geminiRes.data) {
          anyGeminiUsed = true;
          const aiSemScore = Math.max(0, Math.min(100, Math.round(geminiRes.data.semanticAlignmentAdjustment)));
          const blendedDesc = Math.round(baseResult.breakdown.descriptionSimilarity * 0.4 + aiSemScore * 0.6);
          const updatedBreakdown = { ...baseResult.breakdown, descriptionSimilarity: blendedDesc };
          const blendedTotal = Math.max(
            0,
            Math.min(
              100,
              Math.round(
                updatedBreakdown.imageSimilarity * normalizedWeights.imageSimilarity +
                  updatedBreakdown.descriptionSimilarity * normalizedWeights.descriptionSimilarity +
                  updatedBreakdown.categorySimilarity * normalizedWeights.categorySimilarity +
                  updatedBreakdown.locationProximity * normalizedWeights.locationProximity +
                  updatedBreakdown.timestampCompatibility * normalizedWeights.timestampCompatibility +
                  updatedBreakdown.distinctiveCharacteristics * normalizedWeights.distinctiveCharacteristics
              )
            )
          );

          finalResult = {
            confidenceScore: blendedTotal,
            classification: classifyConfidence(blendedTotal),
            breakdown: updatedBreakdown,
            weightsUsed: normalizedWeights,
            matchingCharacteristics:
              geminiRes.data.matchingCharacteristics?.slice(0, 6) || baseResult.matchingCharacteristics,
            differences: geminiRes.data.differences?.slice(0, 6) || baseResult.differences,
            explanation: geminiRes.data.explanation || baseResult.explanation,
            isFallback: false,
          };
        }
      }

      return { lostItem, foundItem, finalResult };
    })
  );

  const createdOrUpdatedMatches = [];
  for (const { lostItem, foundItem, finalResult } of evaluatedResults) {
    const existing = await Match.findOne({ lostItem: lostItem._id, foundItem: foundItem._id });
    let matchDoc;
    if (existing) {
      existing.confidenceScore = finalResult.confidenceScore;
      existing.classification = finalResult.classification;
      existing.breakdown = finalResult.breakdown;
      existing.weightsUsed = finalResult.weightsUsed;
      existing.matchingCharacteristics = finalResult.matchingCharacteristics;
      existing.differences = finalResult.differences;
      existing.explanation = finalResult.explanation;
      existing.isFallback = finalResult.isFallback;
      matchDoc = await existing.save();
    } else {
      matchDoc = await Match.create({
        matchId: generateShortId('MCH'),
        lostItem: lostItem._id,
        foundItem: foundItem._id,
        confidenceScore: finalResult.confidenceScore,
        classification: finalResult.classification,
        breakdown: finalResult.breakdown,
        weightsUsed: finalResult.weightsUsed,
        matchingCharacteristics: finalResult.matchingCharacteristics,
        differences: finalResult.differences,
        explanation: finalResult.explanation,
        isFallback: finalResult.isFallback,
      });
    }

    if (finalResult.confidenceScore >= 50) {
      await LostItem.updateOne({ _id: lostItem._id, status: 'Active' }, { $set: { status: 'Match Found' } });
      await FoundItem.updateOne({ _id: foundItem._id, status: 'Available' }, { $set: { status: 'Match Found' } });
    }

    createdOrUpdatedMatches.push(matchDoc);
  }

  createdOrUpdatedMatches.sort((a, b) => b.confidenceScore - a.confidenceScore);

  return {
    agentName: 'Matching Detective',
    matches: createdOrUpdatedMatches,
    candidatesScanned: candidates.length,
    durationMs: Date.now() - startedAt,
    usedFallback: !anyGeminiUsed,
  };
}
