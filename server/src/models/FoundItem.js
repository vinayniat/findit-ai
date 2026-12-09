import mongoose from 'mongoose';
import { FOUND_ITEM_STATUSES, ITEM_CATEGORIES } from '../config/env.js';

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

const foundItemSchema = new mongoose.Schema(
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
    foundAt: {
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
    // Publicly visible high-level characteristics (redacted/general)
    distinctiveCharacteristics: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    // Private identifying characteristics strictly reserved for ownership verification & admin review
    privateDetails: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1500,
      select: false,
    },
    // Optional secret markings / serial / contents kept hidden from public browse
    privateAttributes: {
      serialOrId: { type: String, default: '', select: false },
      hiddenMarkings: { type: String, default: '', select: false },
      contents: { type: String, default: '', select: false },
    },
    currentItemStatus: {
      type: String,
      required: true,
      enum: FOUND_ITEM_STATUSES,
      default: 'With Finder',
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
      enum: ['Available', 'Match Found', 'Verification In Progress', 'Recovered', 'Flagged', 'Closed'],
      default: 'Available',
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
    collection: 'FoundItems',
  }
);

foundItemSchema.index({ category: 1, status: 1, createdAt: -1 });
foundItemSchema.index({ itemName: 'text', description: 'text', location: 'text' });

export const FoundItem = mongoose.model('FoundItem', foundItemSchema);
