import mongoose from 'mongoose';

const matchResultSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    matchCycle: { type: Number, required: true },
    fixtureCode: { type: String, required: true },
    teamA: { type: String, required: true },
    teamB: { type: String, required: true },
    toss: { type: mongoose.Schema.Types.Mixed, required: true },
    innings1: { type: mongoose.Schema.Types.Mixed, required: true },
    innings2: { type: mongoose.Schema.Types.Mixed, required: true },
    target: { type: Number, required: true },
    winner: { type: String, default: null },
    winnerName: { type: String, default: null },
    marginText: { type: String, required: true },
    isTie: { type: Boolean, default: false },
    startSeq: { type: Number, required: true },
    endSeq: { type: Number, required: true },
    topScorer: { type: mongoose.Schema.Types.Mixed, default: null },
    topBowler: { type: mongoose.Schema.Types.Mixed, default: null },
    aiHighlights: { type: [String], default: [] },
    isSimulated: { type: Boolean, default: true },
    completedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

matchResultSchema.index({ matchId: 1, matchCycle: 1 }, { unique: true });

export const MatchResult = mongoose.models.MatchResult || mongoose.model('MatchResult', matchResultSchema);
