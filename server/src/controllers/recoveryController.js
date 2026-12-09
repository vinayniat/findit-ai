import { RecoveryRecord } from '../models/RecoveryRecord.js';

export async function listRecoveries(req, res, next) {
  try {
    const filter =
      req.user.role === 'admin'
        ? {}
        : { $or: [{ claimant: req.user._id }, { finder: req.user._id }] };

    const records = await RecoveryRecord.find(filter)
      .sort({ updatedAt: -1 })
      .populate('lostItem', 'reportId itemName category images location lastSeenAt')
      .populate('foundItem', 'reportId itemName category images location foundAt currentItemStatus')
      .populate('match', 'matchId confidenceScore classification')
      .populate('claimant', 'name department')
      .populate('finder', 'name department')
      .lean();

    return res.json({ recoveries: records });
  } catch (err) {
    return next(err);
  }
}

export async function getRecoveryById(req, res, next) {
  try {
    const { recoveryId } = req.params;
    const record = await RecoveryRecord.findOne({ recoveryId })
      .populate('lostItem', 'reportId itemName category images location lastSeenAt')
      .populate('foundItem', 'reportId itemName category images location foundAt currentItemStatus')
      .populate('match', 'matchId confidenceScore classification')
      .populate('claimant', 'name department')
      .populate('finder', 'name department')
      .lean();

    if (!record) {
      return res.status(404).json({ error: 'Recovery record not found.' });
    }

    const uid = req.user._id.toString();
    if (
      req.user.role !== 'admin' &&
      record.claimant?._id?.toString() !== uid &&
      record.finder?._id?.toString() !== uid
    ) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    return res.json({ recovery: record });
  } catch (err) {
    return next(err);
  }
}
