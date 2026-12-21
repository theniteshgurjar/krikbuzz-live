import mongoose from 'mongoose';
import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { AppError } from '../utils/errors.js';

/**
 * Atomically submits a next-over prediction inside a MongoDB transaction.
 *
 * Concurrency guarantee:
 *   - Both the simulator and this function mutate `Match.predWriteToken` on the
 *     exact same Match document inside a transaction, preventing write-skew when
 *     a prediction arrives at the same millisecond ball 1 of that over starts.
 *   - Unique compound index `{ userId, matchId, matchCycle, innings, over }`
 *     prevents concurrent duplicate submissions from the same user.
 */
export async function submitPrediction({
  user,
  matchId,
  innings,
  over,
  bucket,
  expectedMatchCycle = undefined,
}) {
  const targetKey = innings * 100 + over;
  const session = await mongoose.startSession();
  let createdPrediction = null;

  try {
    await session.withTransaction(async () => {
      const match = await Match.findOne({ matchId }).session(session);
      if (!match) {
        throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
      }

      if (expectedMatchCycle !== undefined && match.matchCycle !== expectedMatchCycle) {
        throw new AppError(
          'This fixture has already rolled over to a new match cycle',
          409,
          'STALE_MATCH_CYCLE',
        );
      }

      if (innings < match.currentInnings) {
        throw new AppError('This innings has already finished', 409, 'OVER_LOCKED');
      }

      if (match.lockedOverKey >= targetKey) {
        throw new AppError(
          `Predictions for innings ${innings}, over ${over} are locked`,
          409,
          'OVER_LOCKED',
        );
      }

      // Write-conflict fence against simulator delivery start on the same Match doc.
      const guard = await Match.updateOne(
        {
          _id: match._id,
          matchCycle: match.matchCycle,
          currentInnings: { $lte: innings },
          lockedOverKey: { $lt: targetKey },
        },
        { $inc: { predWriteToken: 1 } },
        { session },
      );

      if (guard.modifiedCount === 0) {
        throw new AppError(
          `Predictions for innings ${innings}, over ${over} are locked`,
          409,
          'OVER_LOCKED',
        );
      }

      try {
        const [doc] = await Prediction.create(
          [
            {
              userId: user._id,
              userName: user.name,
              matchId,
              matchCycle: match.matchCycle,
              innings,
              over,
              bucket,
              status: 'PENDING',
            },
          ],
          { session },
        );
        createdPrediction = doc;
      } catch (err) {
        if (err?.code === 11000) {
          throw new AppError(
            `You already submitted a prediction for innings ${innings}, over ${over}`,
            409,
            'DUPLICATE_PREDICTION',
          );
        }
        throw err;
      }
    });
  } finally {
    await session.endSession();
  }

  return createdPrediction;
}

export async function getUserPredictions(userId, matchId, limit = 50) {
  const preds = await Prediction.find({ userId, matchId })
    .sort({ createdAt: -1 })
    .limit(limit);
  return preds.map((p) => p.toPublicJSON());
}
