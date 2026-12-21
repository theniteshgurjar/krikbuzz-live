import mongoose from 'mongoose';

const aiJobSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['COMMENTARY', 'INNINGS_SUMMARY'], required: true },
    idempotencyKey: { type: String, required: true, unique: true },
    matchId: { type: String, required: true },
    matchCycle: { type: Number, required: true },
    seq: { type: Number, default: null },
    innings: { type: Number, default: null },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    status: {
      type: String,
      enum: ['PENDING', 'PROCESSING', 'DONE', 'FAILED'],
      default: 'PENDING',
      required: true,
    },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 2 },
    nextRunAt: { type: Date, default: () => new Date() },
    lockedAt: { type: Date, default: null },
    lastError: { type: String, default: null },
  },
  { timestamps: true },
);

aiJobSchema.index({ type: 1, status: 1, nextRunAt: 1 });
// Automatically expire old AI jobs after 48 hours to keep Atlas M0 storage lean.
aiJobSchema.index({ createdAt: 1 }, { expireAfterSeconds: 48 * 60 * 60 });

export const AiJob = mongoose.models.AiJob || mongoose.model('AiJob', aiJobSchema);
