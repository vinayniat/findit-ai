import mongoose from 'mongoose';

const scoreBreakdownSchema = new mongoose.Schema(
  {
    imageSimilarity: { type: Number, min: 0, max: 100, required: true },
    descriptionSimilarity: { type: Number, min: 0, max: 100, required: true },
    categorySimilarity: { type: Number, min: 0, max: 100, required: true },
    locationProximity: { type: Number, min: 0, max: 100, required: true },
    timestampCompatibility: { type: Number, min: 0, max: 100, required: true },
    distinctiveCharacteristics: { type: Number, min: 0, max: 100, required: true },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    lostItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LostItem',
      required: true,
      index: true,
    },
    foundItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoundItem',
      required: true,
      index: true,
    },
    confidenceScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      index: true,
    },
    classification: {
      type: String,
      required: true,
      enum: ['Excellent Match', 'Strong Match', 'Possible Match', 'Low Confidence'],
      index: true,
    },
    breakdown: {
      type: scoreBreakdownSchema,
      required: true,
    },
    weightsUsed: {
      imageSimilarity: { type: Number, required: true },
      descriptionSimilarity: { type: Number, required: true },
      categorySimilarity: { type: Number, required: true },
      locationProximity: { type: Number, required: true },
      timestampCompatibility: { type: Number, required: true },
      distinctiveCharacteristics: { type: Number, required: true },
    },
    matchingCharacteristics: [{ type: String }],
    differences: [{ type: String }],
    explanation: {
      type: String,
      required: true,
    },
    isFallback: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['Pending Review', 'Verification In Progress', 'Verified', 'Rejected', 'Recovered'],
      default: 'Pending Review',
      index: true,
    },
    disclaimer: {
      type: String,
      default:
        'High confidence indicates strong similarity across visual and contextual signals, not confirmed legal ownership. Ownership verification and administrator approval are required.',
    },
  },
  {
    timestamps: true,
    collection: 'Matches',
  }
);

matchSchema.index({ lostItem: 1, foundItem: 1 }, { unique: true });
matchSchema.index({ confidenceScore: -1, createdAt: -1 });

export const Match = mongoose.model('Match', matchSchema);
