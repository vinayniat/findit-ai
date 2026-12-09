import mongoose from 'mongoose';
import { DEFAULT_MATCH_WEIGHTS } from '../config/env.js';

const systemConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'matching_weights',
    },
    weights: {
      imageSimilarity: { type: Number, default: DEFAULT_MATCH_WEIGHTS.imageSimilarity },
      descriptionSimilarity: { type: Number, default: DEFAULT_MATCH_WEIGHTS.descriptionSimilarity },
      categorySimilarity: { type: Number, default: DEFAULT_MATCH_WEIGHTS.categorySimilarity },
      locationProximity: { type: Number, default: DEFAULT_MATCH_WEIGHTS.locationProximity },
      timestampCompatibility: { type: Number, default: DEFAULT_MATCH_WEIGHTS.timestampCompatibility },
      distinctiveCharacteristics: { type: Number, default: DEFAULT_MATCH_WEIGHTS.distinctiveCharacteristics },
    },
    minimumMatchScore: {
      type: Number,
      default: 35,
      min: 0,
      max: 95,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: 'SystemConfigs',
  }
);

export const SystemConfig = mongoose.model('SystemConfig', systemConfigSchema);
