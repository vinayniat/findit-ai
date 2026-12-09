import mongoose from 'mongoose';
import { VERIFICATION_STATUSES } from '../config/env.js';

const questionItemSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    prompt: { type: String, required: true },
    category: { type: String, default: 'Distinctive Feature' },
    answer: { type: String, default: '' },
    evaluationScore: { type: Number, min: 0, max: 100, default: null },
    evaluationNote: { type: String, default: '' },
  },
  { _id: false }
);

const verificationRequestSchema = new mongoose.Schema(
  {
    verificationId: {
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
    claimant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    questions: {
      type: [questionItemSchema],
      validate: [(v) => v.length >= 3 && v.length <= 5, 'Must contain 3 to 5 verification questions'],
    },
    status: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'Verification Pending',
      index: true,
    },
    aiEvaluation: {
      overallScore: { type: Number, min: 0, max: 100, default: null },
      recommendation: {
        type: String,
        enum: ['Pending', 'Verification Passed', 'Manual Review Required', 'Verification Rejected'],
        default: 'Pending',
      },
      summary: { type: String, default: '' },
      suspiciousFlags: [{ type: String }],
      isFallback: { type: Boolean, default: false },
      evaluatedAt: { type: Date },
    },
    adminDecision: {
      decision: {
        type: String,
        enum: ['Pending', 'Approved', 'Rejected'],
        default: 'Pending',
      },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      notes: { type: String, default: '' },
      reviewedAt: { type: Date },
    },
    submittedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    collection: 'VerificationRequests',
  }
);

verificationRequestSchema.index({ match: 1, claimant: 1 });

export const VerificationRequest = mongoose.model('VerificationRequest', verificationRequestSchema);
