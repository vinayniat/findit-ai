import mongoose from 'mongoose';
import { ITEM_CATEGORIES } from '../config/env.js';

const imageAssetSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    storagePath: { type: String, default: '' },
    mimeType: { type: String, default: 'image/jpeg' },
    size: { type: Number, default: 0 },
    provider: { type: String, enum: ['cloudinary', 'firebase-storage', 'local-disk'], default: 'local-disk' },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isPublic: { type: Boolean, default: true },
  },
  { _id: false }
);

const aiAnalysisSchema = new mongoose.Schema(
  {
    category: { type: String, default: '' },
    item: { type: String, default: '' },
    color: { type: String, default: '' },
    brand: { type: String, default: '' },
    features: [{ type: String }],
    description: { type: String, default: '' },
    keywords: [{ type: String }],
    isFallback: { type: Boolean, default: false },
    modelUsed: { type: String, default: '' },
    analyzedAt: { type: Date },
  },
  { _id: false }
);

const lostItemSchema = new mongoose.Schema(
  {
    reportId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    itemName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    category: {
      type: String,
      required: true,
      enum: ITEM_CATEGORIES,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 2000,
    },
    images: {
      type: [imageAssetSchema],
      default: [],
    },
    lastSeenAt: {
      type: Date,
      required: true,
      index: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
      index: true,
    },
    locationZone: {
      type: String,
      trim: true,
      default: '',
    },
    distinctiveCharacteristics: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    additionalInfo: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    aiAnalysis: {
      type: aiAnalysisSchema,
      default: () => ({}),
    },
    embedding: {
      type: [Number],
      default: [],
      select: false,
    },
    status: {
      type: String,
      enum: ['Active', 'Match Found', 'Verification In Progress', 'Recovered', 'Flagged', 'Closed'],
      default: 'Active',
      index: true,
    },
    isSuspicious: {
      type: Boolean,
      default: false,
    },
    suspiciousReason: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
    collection: 'LostItems',
  }
);

lostItemSchema.index({ category: 1, status: 1, createdAt: -1 });
lostItemSchema.index({ itemName: 'text', description: 'text', location: 'text', distinctiveCharacteristics: 'text' });

export const LostItem = mongoose.model('LostItem', lostItemSchema);
