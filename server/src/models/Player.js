import mongoose from 'mongoose';

const playerSchema = new mongoose.Schema(
  {
    playerId: { type: String, required: true, unique: true },
    teamCode: { type: String, required: true, index: true },
    name: { type: String, required: true },
    role: { type: String, enum: ['BAT', 'BOWL', 'AR', 'WK'], required: true },
    battingOrder: { type: Number, required: true, min: 1, max: 11 },
    bowlingEligible: { type: Boolean, default: false },
    attrs: {
      bat: { type: Number, default: 50 },
      bowl: { type: Number, default: 50 },
    },
    isSimulated: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const Player = mongoose.models.Player || mongoose.model('Player', playerSchema);
