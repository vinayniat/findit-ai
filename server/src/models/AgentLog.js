import mongoose from 'mongoose';

const agentLogSchema = new mongoose.Schema(
  {
    logId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    workflowRunId: {
      type: String,
      required: true,
      index: true,
    },
    agentName: {
      type: String,
      required: true,
      enum: ['Image Detective', 'Matching Detective', 'Ownership Verification Agent', 'Recovery Coordinator'],
      index: true,
    },
    action: {
      type: String,
      required: true,
    },
    relatedReportId: { type: String, default: '', index: true },
    relatedMatchId: { type: String, default: '', index: true },
    inputSummary: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    outputSummary: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    modelUsed: {
      type: String,
      default: 'deterministic-orchestrator',
    },
    usedFallback: {
      type: Boolean,
      default: false,
    },
    durationMs: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['SUCCESS', 'FAILED', 'ESCALATED'],
      default: 'SUCCESS',
      index: true,
    },
    errorMessage: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
    collection: 'AgentLogs',
  }
);

agentLogSchema.index({ createdAt: -1 });

export const AgentLog = mongoose.model('AgentLog', agentLogSchema);
