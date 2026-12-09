import { getMatchingConfig } from '../agents/orchestrator.js';
import { runMatchingDetective } from '../agents/matchingDetective.js';
import { FoundItem } from '../models/FoundItem.js';
import { LostItem } from '../models/LostItem.js';
import { Match } from '../models/Match.js';

export async function listMatches(req, res, next) {
  try {
    const isAdmin = req.user.role === 'admin';
    const { classification, minScore } = req.query;

    const filter = {};
    if (classification && classification !== 'all') {
      filter.classification = classification;
    }
    if (minScore) {
      filter.confidenceScore = { $gte: Number(minScore) || 0 };
    }

    let matches = await Match.find(filter)
      .sort({ confidenceScore: -1, createdAt: -1 })
      .populate({
        path: 'lostItem',
        select: 'reportId itemName category description images lastSeenAt location distinctiveCharacteristics status reporter aiAnalysis',
        populate: { path: 'reporter', select: 'name department' },
      })
      .populate({
        path: 'foundItem',
        // Never leak privateDetails in Match API responses
        select: 'reportId itemName category description images foundAt location distinctiveCharacteristics currentItemStatus status reporter aiAnalysis',
        populate: { path: 'reporter', select: 'name department' },
      })
      .lean();

    if (!isAdmin) {
      const uid = req.user._id.toString();
      matches = matches.filter(
        (m) =>
          m.lostItem?.reporter?._id?.toString() === uid ||
          m.foundItem?.reporter?._id?.toString() === uid
      );
    }

    return res.json({ matches });
  } catch (err) {
    return next(err);
  }
}

export async function getMatchById(req, res, next) {
  try {
    const { matchId } = req.params;
    const match = await Match.findOne({ matchId })
      .populate({
        path: 'lostItem',
        select: '-embedding',
        populate: { path: 'reporter', select: 'name department' },
      })
      .populate({
        path: 'foundItem',
        select: '-privateDetails -privateAttributes -embedding',
        populate: { path: 'reporter', select: 'name department' },
      })
      .lean();

    if (!match) {
      return res.status(404).json({ error: 'Match record not found.' });
    }

    const uid = req.user._id.toString();
    const isOwnerOrFinder =
      match.lostItem?.reporter?._id?.toString() === uid ||
      match.foundItem?.reporter?._id?.toString() === uid;

    if (req.user.role !== 'admin' && !isOwnerOrFinder) {
      return res.status(403).json({ error: 'You do not have permission to view this match.' });
    }

    return res.json({ match });
  } catch (err) {
    return next(err);
  }
}

export async function recomputeMatchesForReport(req, res, next) {
  try {
    const { type, reportId } = req.body;
    const config = await getMatchingConfig();

    const item =
      type === 'lost'
        ? await LostItem.findOne({ reportId }).select('+embedding')
        : await FoundItem.findOne({ reportId }).select('+embedding');

    if (!item) {
      return res.status(404).json({ error: 'Report not found.' });
    }

    if (req.user.role !== 'admin' && item.reporter.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const result = await runMatchingDetective({
      sourceType: type,
      item,
      weights: config.weights,
      minScore: config.minimumMatchScore,
    });

    return res.json({
      matchesFound: result.matches.length,
      matches: result.matches,
    });
  } catch (err) {
    return next(err);
  }
}
