import mongoose from 'mongoose';

const timelineEventSchema = new mongoose.Schema(
  {
    stage: { type: String, required: true },
    note: { type: String, default: '' },
    actorRole: { type: String, enum: ['system', 'user', 'admin'], default: 'system' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const recoveryRecordSchema = new mongoose.Schema(
  {
    recoveryId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    match: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
      index: true,
    },
    verificationRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'VerificationRequest',
      required: true,
    },
    lostItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LostItem',
      required: true,
    },
    foundItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoundItem',
      required: true,
    },
    claimant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    finder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['Awaiting Admin Approval', 'Approved for Handoff', 'Handoff Scheduled', 'Recovered', 'Rejected'],
      default: 'Awaiting Admin Approval',
      index: true,
    },
    pickupLocation: {
      type: String,
      default: 'Campus Security & Lost-and-Found Desk',
    },
    handoffCode: {
      type: String,
      required: true,
    },
    scheduledAt: {
      type: Date,
    },
    recoveredAt: {
      type: Date,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    adminNotes: {
      type: String,
      default: '',
    },
    timeline: {
      type: [timelineEventSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'RecoveryRecords',
  }
);

export const RecoveryRecord = mongoose.model('RecoveryRecord', recoveryRecordSchema);
