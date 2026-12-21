import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true, maxlength: 80 },
    text: { type: String, required: true, maxlength: 300 },
    moderation: {
      allowed: { type: Boolean, default: true },
      category: { type: String, default: 'clean' },
      provider: { type: String, default: 'baseline_rule_filter' },
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Fast recent approved chat history lookup per match.
chatMessageSchema.index({ matchId: 1, createdAt: -1 });

chatMessageSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    matchId: this.matchId,
    userId: this.userId.toString(),
    userName: this.userName,
    text: this.text,
    createdAt: this.createdAt,
  };
};

export const ChatMessage =
  mongoose.models.ChatMessage || mongoose.model('ChatMessage', chatMessageSchema);
