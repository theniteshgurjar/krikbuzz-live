import mongoose from 'mongoose';

/**
 * Intentionally lean Ball document to minimize storage over 41+ days of continuous simulation.
 * Display names/rosters are hydrated from static/cached player catalog on serialization.
 */
const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    seq: { type: Number, required: true },
    matchCycle: { type: Number, required: true },
    innings: { type: Number, enum: [1, 2], required: true },
    over: { type: Number, min: 1, max: 20, required: true },
    ballInOver: { type: Number, min: 0, max: 6, required: true },
    isLegal: { type: Boolean, required: true },
    outcome: { type: String, enum: ['0', '1', '2', '3', '4', '6', 'W', 'WD', 'NB'], required: true },
    batterRuns: { type: Number, required: true },
    extras: { type: Number, required: true },
    extraType: { type: String, enum: ['NONE', 'WIDE', 'NO_BALL'], default: 'NONE' },
    totalRuns: { type: Number, required: true },
    isWicket: { type: Boolean, default: false },
    isFreeHit: { type: Boolean, default: false },
    freeHitSaved: { type: Boolean, default: false },
    batterId: { type: String, required: true },
    nonStrikerId: { type: String, required: true },
    bowlerId: { type: String, required: true },
    dismissal: { type: mongoose.Schema.Types.Mixed, default: null },
    scoreAfter: {
      runs: { type: Number, required: true },
      wickets: { type: Number, required: true },
      legalBalls: { type: Number, required: true },
      overs: { type: String, required: true },
    },
    commentary: { type: String, default: null },
    commentarySource: { type: String, enum: ['pending', 'llm', 'fallback'], default: 'pending' },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  },
);

// Guarantees global monotonic unique sequence per match + blazing-fast replay queries.
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
// Supports over summaries, prediction settlement, and Ask the Match queries.
ballSchema.index({ matchId: 1, matchCycle: 1, innings: 1, over: 1 });

export const Ball = mongoose.models.Ball || mongoose.model('Ball', ballSchema);

const TTL_INDEX_NAME = 'ball_createdAt_ttl';

/**
 * Configures or updates the rolling TTL index on Ball.createdAt.
 * Match.lastSeq and MatchResult archives are never deleted by this TTL.
 * Set retentionDays = 0 to disable expiration completely.
 */
export async function syncBallRetentionIndex(retentionDays = 3) {
  const existing = await Ball.collection.indexes().catch(() => []);
  const current = existing.find((idx) => idx.name === TTL_INDEX_NAME);

  if (retentionDays <= 0) {
    if (current) {
      await Ball.collection.dropIndex(TTL_INDEX_NAME);
    }
    return { enabled: false, retentionDays: 0 };
  }

  const expireAfterSeconds = retentionDays * 24 * 60 * 60;
  if (current) {
    if (current.expireAfterSeconds !== expireAfterSeconds) {
      await Ball.db.db.command({
        collMod: Ball.collection.collectionName,
        index: { name: TTL_INDEX_NAME, expireAfterSeconds },
      });
    }
  } else {
    await Ball.collection.createIndex(
      { createdAt: 1 },
      { name: TTL_INDEX_NAME, expireAfterSeconds },
    );
  }
  return { enabled: true, retentionDays, expireAfterSeconds };
}
