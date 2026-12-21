import mongoose from 'mongoose';

const matchSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, unique: true },
    matchCycle: { type: Number, required: true, default: 1 },
    fixtureIndex: { type: Number, required: true, default: 0 },
    fixtureCode: { type: String, required: true },
    status: { type: String, enum: ['LIVE', 'COMPLETED'], default: 'LIVE' },
    isSimulated: { type: Boolean, default: true },
    teamA: { type: String, required: true },
    teamB: { type: String, required: true },
    toss: {
      winner: { type: String, required: true },
      decision: { type: String, enum: ['bat', 'bowl'], required: true },
    },
    currentInnings: { type: Number, enum: [1, 2], default: 1 },
    currentOver: { type: Number, min: 1, max: 20, default: 1 },
    legalBallsInOver: { type: Number, min: 0, max: 5, default: 0 },
    // Global monotonic delivery sequence; never resets across fixture rollovers.
    lastSeq: { type: Number, required: true, default: 0 },
    // Atomic over-lock guard: innings*100 + over once ball 1 of that over is attempted.
    lockedOverKey: { type: Number, required: true, default: 0 },
    // Touched by prediction transactions to prevent MongoDB write-skew against simulator.
    predWriteToken: { type: Number, required: true, default: 0 },
    nextBallIsFreeHit: { type: Boolean, default: false },
    target: { type: Number, default: null },
    innings1: { type: mongoose.Schema.Types.Mixed, required: true },
    innings2: { type: mongoose.Schema.Types.Mixed, default: null },
    cycleStartSeq: { type: Number, required: true, default: 1 },
    lastResult: { type: mongoose.Schema.Types.Mixed, default: null },
    inningsSummaries: { type: [mongoose.Schema.Types.Mixed], default: [] },
    lastBallAt: { type: Date, default: null },
  },
  { timestamps: true, minimize: false },
);

export const Match = mongoose.models.Match || mongoose.model('Match', matchSchema);
