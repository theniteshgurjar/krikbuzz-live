import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    shortName: { type: String, required: true },
    theme: {
      primary: { type: String, required: true },
      accent: { type: String, required: true },
    },
    isSimulated: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const Team = mongoose.models.Team || mongoose.model('Team', teamSchema);
