import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { MatchResult } from '../models/MatchResult.js';
import {
  serializeBall,
  serializeMatchDetail,
  serializeMatchSummary,
} from '../services/matchSerializer.js';
import { AppError } from '../utils/errors.js';

export function createMatchController({ simulatorService }) {
  return {
    async listMatches(_req, res) {
      const matches = await Match.find().sort({ matchId: 1 });
      return res.status(200).json({
        matches: matches.map(serializeMatchSummary),
      });
    },

    async getMatch(req, res) {
      const { id } = req.validated.params;
      const match = await Match.findOne({ matchId: id });
      if (!match) {
        throw new AppError(`Match not found: ${id}`, 404, 'MATCH_NOT_FOUND');
      }

      const recentBalls = await Ball.find({
        matchId: id,
        matchCycle: match.matchCycle,
      })
        .sort({ seq: -1 })
        .limit(120)
        .lean();

      return res.status(200).json({
        match: serializeMatchDetail(match, recentBalls.reverse()),
      });
    },

    /**
     * Exact mandatory contract:
     * GET /api/matches/:id/balls?since=<seq> -> { "balls": [...] }
     * Returns EVERY ball with seq > since in ascending seq order (never truncated).
     */
    async getBallsSince(req, res) {
      const { id } = req.validated.params;
      const { since } = req.validated.query;

      const matchExists = await Match.exists({ matchId: id });
      if (!matchExists) {
        throw new AppError(`Match not found: ${id}`, 404, 'MATCH_NOT_FOUND');
      }

      const balls = await Ball.find({
        matchId: id,
        seq: { $gt: since },
      })
        .sort({ seq: 1 })
        .lean();

      return res.status(200).json({
        balls: balls.map(serializeBall),
      });
    },

    async getMatchHistory(req, res) {
      const { id } = req.validated.params;
      const results = await MatchResult.find({ matchId: id })
        .sort({ matchCycle: -1 })
        .limit(30)
        .lean();

      return res.status(200).json({ results });
    },

    /**
     * Admin-only manual delivery trigger sharing the exact same simulator lock.
     */
    async simulate(req, res) {
      const { id } = req.validated.params;
      const { count } = req.validated.body;

      const delivered = [];
      let latestMatch = null;
      for (let i = 0; i < count; i += 1) {
        const result = await simulatorService.stepDelivery(id);
        delivered.push(serializeBall(result.ball));
        latestMatch = result.match;
      }

      return res.status(200).json({
        ball: delivered[delivered.length - 1],
        balls: delivered,
        match: serializeMatchSummary(latestMatch),
      });
    },
  };
}
