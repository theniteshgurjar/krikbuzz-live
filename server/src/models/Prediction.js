import mongoose from 'mongoose';

export const PREDICTION_BUCKETS = Object.freeze(['0-5', '6-10', '11+']);
export const PREDICTION_STATUSES = Object.freeze(['PENDING', 'SETTLED', 'VOID']);

const predictionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
    matchId: { type: String, required: true },
    matchCycle: { type: Number, required: true },
    innings: { type: Number, enum: [1, 2], required: true },
    over: { type: Number, min: 1, max: 20, required: true },
    bucket: { type: String, enum: PREDICTION_BUCKETS, required: true },
    status: { type: String, enum: PREDICTION_STATUSES, default: 'PENDING', required: true },
    actualRuns: { type: Number, default: null },
    actualBucket: { type: String, enum: [...PREDICTION_BUCKETS, null], default: null },
    incompleteOver: { type: Boolean, default: false },
    pointsAwarded: { type: Number, default: 0 },
    settledAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Structural guarantee: at most ONE prediction per user per match/cycle/innings/over.
predictionSchema.index(
  { userId: 1, matchId: 1, matchCycle: 1, innings: 1, over: 1 },
  { unique: true },
);
// Fast idempotent over settlement lookup.
predictionSchema.index({ matchId: 1, matchCycle: 1, innings: 1, over: 1, status: 1 });
// Fast leaderboard aggregation from settled records.
predictionSchema.index({ matchId: 1, status: 1, userId: 1 });

predictionSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    matchId: this.matchId,
    matchCycle: this.matchCycle,
    innings: this.innings,
    over: this.over,
    bucket: this.bucket,
    status: this.status,
    actualRuns: this.actualRuns,
    actualBucket: this.actualBucket,
    incompleteOver: this.incompleteOver,
    pointsAwarded: this.pointsAwarded,
    settledAt: this.settledAt,
    createdAt: this.createdAt,
  };
};

export const Prediction =
  mongoose.models.Prediction || mongoose.model('Prediction', predictionSchema);
