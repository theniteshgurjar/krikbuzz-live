import { ChatMessage } from '../models/ChatMessage.js';
import { Match } from '../models/Match.js';
import { AppError } from '../utils/errors.js';
import { checkBaselineModeration } from '../services/baselineModeration.js';

export function createChatController({ moderateMessage = null, onChatBroadcast = null } = {}) {
  return {
    async getHistory(req, res) {
      const { id } = req.validated.params;
      const { limit } = req.validated.query;

      const exists = await Match.exists({ matchId: id });
      if (!exists) {
        throw new AppError(`Match not found: ${id}`, 404, 'MATCH_NOT_FOUND');
      }

      const docs = await ChatMessage.find({ matchId: id })
        .sort({ createdAt: -1 })
        .limit(limit);

      return res.status(200).json({
        messages: docs.reverse().map((d) => d.toPublicJSON()),
      });
    },

    /**
     * Mandatory contract:
     * POST /api/matches/:id/chat
     * Body: { text }
     *   - Rate limited to 5 msgs / 10 s per fan (HTTP 429)
     *   - Moderated before save/broadcast (HTTP 422 on abuse, HTTP 503 if AI mod unavailable)
     */
    async postMessage(req, res) {
      const { id } = req.validated.params;
      const { text } = req.validated.body;

      const exists = await Match.exists({ matchId: id });
      if (!exists) {
        throw new AppError(`Match not found: ${id}`, 404, 'MATCH_NOT_FOUND');
      }

      // Run moderation BEFORE persisting or broadcasting.
      let modResult;
      try {
        if (typeof moderateMessage === 'function') {
          modResult = await moderateMessage(text);
        } else {
          modResult = checkBaselineModeration(text);
        }
      } catch (err) {
        // Fail-closed: never publish unmoderated content when moderation errors out!
        if (err instanceof AppError) throw err;
        throw new AppError(
          'Chat moderation is temporarily unavailable. Please try again.',
          503,
          'MODERATION_UNAVAILABLE',
        );
      }

      if (!modResult || modResult.allowed !== true) {
        return res.status(422).json({
          error: modResult?.reason || 'Message blocked by moderation policy',
          code: 'MODERATION_BLOCKED',
          category: modResult?.category || 'harassment',
          reason: modResult?.reason || 'Contains abusive or inappropriate content',
        });
      }

      const created = await ChatMessage.create({
        matchId: id,
        userId: req.user._id,
        userName: req.user.name,
        text,
        moderation: {
          allowed: true,
          category: modResult.category || 'clean',
          provider: modResult.provider || 'baseline_rule_filter',
        },
      });

      const message = created.toPublicJSON();
      if (typeof onChatBroadcast === 'function') {
        onChatBroadcast(id, {
          type: 'chat',
          matchId: id,
          message,
        });
      }

      return res.status(201).json({ message });
    },
  };
}
