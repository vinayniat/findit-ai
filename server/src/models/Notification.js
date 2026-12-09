import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    notificationId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      required: true,
      enum: [
        'POTENTIAL_MATCH',
        'STRONG_MATCH',
        'VERIFICATION_REQUIRED',
        'VERIFICATION_COMPLETED',
        'RECOVERY_APPROVED',
        'ADMIN_INTERVENTION',
        'SYSTEM_ALERT',
      ],
      index: true,
    },
    title: {
      type: String,
      required: true,
      maxlength: 140,
    },
    // Strictly privacy-safe summary without exposing PII or secret verification answers
    message: {
      type: String,
      required: true,
      maxlength: 500,
    },
    relatedMatchId: { type: String, default: '' },
    relatedReportId: { type: String, default: '' },
    relatedVerificationId: { type: String, default: '' },
    actionUrl: { type: String, default: '/notifications' },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    collection: 'Notifications',
  }
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
