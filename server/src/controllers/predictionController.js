import { getLeaderboard } from '../services/leaderboardService.js';
import { getUserPredictions, submitPrediction } from '../services/predictionService.js';

export function createPredictionController() {
  return {
    /**
     * Mandatory contract:
     * POST /api/matches/:id/predictions
     * Body: { innings, over, bucket } where bucket is "0-5" | "6-10" | "11+"
     */
    async createPrediction(req, res) {
      const { id } = req.validated.params;
      const { innings, over, bucket, matchCycle } = req.validated.body;

      const prediction = await submitPrediction({
        user: req.user,
        matchId: id,
        innings,
        over,
        bucket,
        expectedMatchCycle: matchCycle,
      });

      return res.status(201).json({
        prediction: prediction.toPublicJSON(),
      });
    },

    async myPredictions(req, res) {
      const { id } = req.validated.params;
      const predictions = await getUserPredictions(req.user._id, id);
      return res.status(200).json({ predictions });
    },

    /**
     * Mandatory contract:
     * GET /api/matches/:id/leaderboard
     */
    async leaderboard(req, res) {
      const { id } = req.validated.params;
      const data = await getLeaderboard(id, {
        currentUserId: req.user?._id || null,
      });
      return res.status(200).json(data);
    },
  };
}
