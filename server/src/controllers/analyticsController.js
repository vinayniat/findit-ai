import { ITEM_CATEGORIES } from '../config/env.js';
import { FoundItem } from '../models/FoundItem.js';
import { LostItem } from '../models/LostItem.js';
import { Match } from '../models/Match.js';
import { Notification } from '../models/Notification.js';
import { RecoveryRecord } from '../models/RecoveryRecord.js';
import { VerificationRequest } from '../models/VerificationRequest.js';

export async function getPublicStats(_req, res, next) {
  try {
    const [totalLost, totalFound, totalMatches, recoveredCount] = await Promise.all([
      LostItem.countDocuments(),
      FoundItem.countDocuments(),
      Match.countDocuments({ confidenceScore: { $gte: 50 } }),
      RecoveryRecord.countDocuments({ status: 'Recovered' }),
    ]);

    const matchRate = totalLost > 0 ? Math.min(100, Math.round((totalMatches / totalLost) * 100)) : 0;

    return res.json({
      totalLost,
      totalFound,
      totalMatches,
      recoveredCount,
      matchRate,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getUserDashboard(req, res, next) {
  try {
    const uid = req.user._id;

    const [
      totalLostSystem,
      totalFoundSystem,
      myLostReports,
      myFoundReports,
      myNotifications,
      unreadNotifications,
      allUserMatches,
      myVerifications,
      myRecoveries,
    ] = await Promise.all([
      LostItem.countDocuments(),
      FoundItem.countDocuments(),
      LostItem.find({ reporter: uid }).sort({ createdAt: -1 }).lean(),
      FoundItem.find({ reporter: uid }).select('-privateDetails -privateAttributes -embedding').sort({ createdAt: -1 }).lean(),
      Notification.find({ recipient: uid }).sort({ createdAt: -1 }).limit(8).lean(),
      Notification.countDocuments({ recipient: uid, isRead: false }),
      Match.find()
        .sort({ confidenceScore: -1, createdAt: -1 })
        .populate('lostItem', 'reportId itemName category images location reporter')
        .populate('foundItem', 'reportId itemName category images location currentItemStatus reporter')
        .lean(),
      VerificationRequest.find({ claimant: uid }).sort({ createdAt: -1 }).lean(),
      RecoveryRecord.find({ $or: [{ claimant: uid }, { finder: uid }] })
        .sort({ updatedAt: -1 })
        .populate('lostItem', 'reportId itemName')
        .populate('foundItem', 'reportId itemName')
        .lean(),
    ]);

    const uidStr = uid.toString();
    const myMatches = allUserMatches.filter(
      (m) =>
        m.lostItem?.reporter?.toString() === uidStr ||
        m.foundItem?.reporter?.toString() === uidStr
    );

    const verifiedMatchesCount = myMatches.filter((m) => m.status === 'Verified' || m.status === 'Recovered').length;
    const recoveredItemsCount = myRecoveries.filter((r) => r.status === 'Recovered').length;
    const pendingVerificationCount = myVerifications.filter((v) =>
      ['Verification Pending', 'Verification In Progress', 'Manual Review Required'].includes(v.status)
    ).length;

    return res.json({
      kpis: {
        totalLost: req.user.role === 'admin' ? totalLostSystem : myLostReports.length,
        totalFound: req.user.role === 'admin' ? totalFoundSystem : myFoundReports.length,
        systemLostCount: totalLostSystem,
        systemFoundCount: totalFoundSystem,
        potentialMatches: myMatches.length,
        verifiedMatches: verifiedMatchesCount,
        itemsRecovered: recoveredItemsCount,
        pendingVerifications: pendingVerificationCount,
        unreadNotifications,
      },
      myLostReports,
      myFoundReports,
      aiMatchSuggestions: myMatches.slice(0, 6),
      recentNotifications: myNotifications,
      recoveryProgress: myRecoveries,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getFullAnalytics(_req, res, next) {
  try {
    const [
      totalLost,
      totalFound,
      totalMatches,
      strongOrAboveMatches,
      recoveredRecords,
      lostByCatAgg,
      foundByCatAgg,
      lostMonthlyAgg,
      foundMonthlyAgg,
      confidenceDistAgg,
    ] = await Promise.all([
      LostItem.countDocuments(),
      FoundItem.countDocuments(),
      Match.countDocuments(),
      Match.countDocuments({ confidenceScore: { $gte: 50 } }),
      RecoveryRecord.find({ status: 'Recovered' }).populate('lostItem', 'createdAt').lean(),
      LostItem.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
      FoundItem.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
      LostItem.aggregate([
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            lost: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      FoundItem.aggregate([
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            found: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Match.aggregate([{ $group: { _id: '$classification', count: { $sum: 1 } } }]),
    ]);

    const matchedLostIds = await Match.distinct('lostItem', { confidenceScore: { $gte: 50 } });
    const matchingSuccessRate =
      totalLost > 0 ? Math.round((matchedLostIds.length / totalLost) * 100) : 0;

    const recoverySuccessRate =
      totalLost > 0 ? Math.round((recoveredRecords.length / totalLost) * 100) : 0;

    let averageRecoveryHours = 0;
    if (recoveredRecords.length > 0) {
      const totalHours = recoveredRecords.reduce((sum, rec) => {
        const start = new Date(rec.lostItem?.createdAt || rec.createdAt).getTime();
        const end = new Date(rec.recoveredAt || rec.updatedAt).getTime();
        return sum + Math.max(1, (end - start) / (1000 * 60 * 60));
      }, 0);
      averageRecoveryHours = Number((totalHours / recoveredRecords.length).toFixed(1));
    }

    const lostCatMap = new Map(lostByCatAgg.map((c) => [c._id, c.count]));
    const foundCatMap = new Map(foundByCatAgg.map((c) => [c._id, c.count]));
    const categories = ITEM_CATEGORIES.map((cat) => ({
      category: cat,
      lost: lostCatMap.get(cat) || 0,
      found: foundCatMap.get(cat) || 0,
    }));

    const monthsMap = new Map();
    for (const m of lostMonthlyAgg) {
      monthsMap.set(m._id, { month: m._id, lost: m.lost, found: 0 });
    }
    for (const m of foundMonthlyAgg) {
      const existing = monthsMap.get(m._id) || { month: m._id, lost: 0, found: 0 };
      existing.found = m.found;
      monthsMap.set(m._id, existing);
    }
    const monthlyReports = Array.from(monthsMap.values()).sort((a, b) => a.month.localeCompare(b.month));

    const classificationsOrder = ['Excellent Match', 'Strong Match', 'Possible Match', 'Low Confidence'];
    const confMap = new Map(confidenceDistAgg.map((d) => [d._id, d.count]));
    const confidenceDistribution = classificationsOrder.map((label) => ({
      classification: label,
      count: confMap.get(label) || 0,
    }));

    return res.json({
      summary: {
        totalLost,
        totalFound,
        totalMatches,
        actionableMatches: strongOrAboveMatches,
        recoveredCount: recoveredRecords.length,
        matchingSuccessRate,
        recoverySuccessRate,
        averageRecoveryHours,
      },
      categories,
      monthlyReports,
      confidenceDistribution,
    });
  } catch (err) {
    return next(err);
  }
}
