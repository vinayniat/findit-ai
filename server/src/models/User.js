import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    firebaseUid: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    photoUrl: {
      type: String,
      default: '',
    },
    passwordHash: {
      type: String,
      select: false,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
      index: true,
    },
    campusId: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    department: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    campusVerified: {
      type: Boolean,
      default: false,
    },
    authProvider: {
      type: String,
      enum: ['firebase', 'google', 'dev-local'],
      default: 'dev-local',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: 'Users',
  }
);

export const User = mongoose.model('User', userSchema);
