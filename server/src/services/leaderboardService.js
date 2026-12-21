import { Prediction } from '../models/Prediction.js';

/**
 * Derives leaderboard totals directly from SETTLED (and VOID counts) Prediction records.
 * Eliminates double-award drift that mutable user point counters can suffer after retries.
 */
export async function getLeaderboard(matchId, { currentUserId = null, limit = 50 } = {}) {
  const rows = await Prediction.aggregate([
    {
      $match: {
        matchId,
        status: { $in: ['SETTLED', 'VOID'] },
      },
    },
    {
      $group: {
        _id: '$userId',
        userName: { $last: '$userName' },
        totalPoints: {
          $sum: { $cond: [{ $eq: ['$status', 'SETTLED'] }, '$pointsAwarded', 0] },
        },
        totalPredictions: {
          $sum: { $cond: [{ $eq: ['$status', 'SETTLED'] }, 1, 0] },
        },
        correctPredictions: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ['$status', 'SETTLED'] }, { $eq: ['$pointsAwarded', 10] }] },
              1,
              0,
            ],
          },
        },
        adjacentPredictions: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ['$status', 'SETTLED'] }, { $eq: ['$pointsAwarded', 3] }] },
              1,
              0,
            ],
          },
        },
        voidPredictions: {
          $sum: { $cond: [{ $eq: ['$status', 'VOID'] }, 1, 0] },
        },
      },
    },
    {
      $addFields: {
        accuracy: {
          $cond: [
            { $gt: ['$totalPredictions', 0] },
            {
              $round: [
                { $multiply: [{ $divide: ['$correctPredictions', '$totalPredictions'] }, 100] },
                1,
              ],
            },
            0,
          ],
        },
      },
    },
    {
      $sort: {
        totalPoints: -1,
        correctPredictions: -1,
        accuracy: -1,
        _id: 1,
      },
    },
  ]);

  const ranked = rows.map((row, idx) => ({
    rank: idx + 1,
    userId: row._id.toString(),
    userName: row.userName,
    totalPoints: row.totalPoints,
    totalPredictions: row.totalPredictions,
    correctPredictions: row.correctPredictions,
    adjacentPredictions: row.adjacentPredictions,
    voidPredictions: row.voidPredictions,
    accuracy: row.accuracy,
  }));

  const currentUserEntry = currentUserId
    ? ranked.find((r) => r.userId === currentUserId.toString()) || null
    : null;

  return {
    leaderboard: ranked.slice(0, limit),
    currentUserRank: currentUserEntry,
  };
}
