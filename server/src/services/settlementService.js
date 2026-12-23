import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { logger } from '../utils/logger.js';
import { scorePredictionBucket } from './scoring.js';

/**
 * Idempotently settles every PENDING prediction for a completed (or incomplete final) over.
 *
 * Documented policy:
 *   - Full over (6 legal balls): score totalRuns (including extras) → 10 / 3 / 0 pts.
 *   - Incomplete over (1–5 legal balls due to all-out/chase): status = 'VOID',
 *     pointsAwarded = 0, incompleteOver = true (excluded from accuracy denominator).
 *   - Safe across retries and restarts via conditional `{ status: 'PENDING' }` update.
 */
export async function settleOverPredictions({
  matchId,
  matchCycle,
  innings,
  over,
  incompleteOver = false,
}) {
  const pending = await Prediction.find({
    matchId,
    matchCycle,
    innings,
    over,
    status: 'PENDING',
  });

  if (pending.length === 0) {
    return { settledCount: 0, voidedCount: 0, actualRuns: null, outcomes: [] };
  }

  const balls = await Ball.find({ matchId, matchCycle, innings, over })
    .select('totalRuns isLegal')
    .lean();

  const actualRuns = balls.reduce((sum, b) => sum + b.totalRuns, 0);
  const legalCount = balls.reduce((sum, b) => sum + (b.isLegal ? 1 : 0), 0);
  const isIncomplete = incompleteOver || legalCount < 6;
  const now = new Date();

  let settledCount = 0;
  let voidedCount = 0;
  const outcomes = [];

  for (const pred of pending) {
    if (isIncomplete) {
      const res = await Prediction.updateOne(
        { _id: pred._id, status: 'PENDING' },
        {
          $set: {
            status: 'VOID',
            actualRuns,
            actualBucket: null,
            incompleteOver: true,
            pointsAwarded: 0,
            settledAt: now,
          },
        },
      );
      if (res.modifiedCount > 0) {
        voidedCount += 1;
        outcomes.push({
          userId: pred.userId.toString(),
          matchCycle,
          innings,
          over,
          bucket: pred.bucket,
          status: 'VOID',
          actualRuns,
          actualBucket: null,
          pointsAwarded: 0,
        });
      }
    } else {
      const { actualBucket, pointsAwarded } = scorePredictionBucket(pred.bucket, actualRuns);
      const res = await Prediction.updateOne(
        { _id: pred._id, status: 'PENDING' },
        {
          $set: {
            status: 'SETTLED',
            actualRuns,
            actualBucket,
            incompleteOver: false,
            pointsAwarded,
            settledAt: now,
          },
        },
      );
      if (res.modifiedCount > 0) {
        settledCount += 1;
        outcomes.push({
          userId: pred.userId.toString(),
          matchCycle,
          innings,
          over,
          bucket: pred.bucket,
          status: 'SETTLED',
          actualRuns,
          actualBucket,
          pointsAwarded,
        });
      }
    }
  }

  return { settledCount, voidedCount, actualRuns, outcomes };
}

/**
 * Voids unstarted future-over predictions when an innings ends early (all-out / chase).
 */
export async function voidUnstartedInningsPredictions({ matchId, matchCycle, innings }) {
  const res = await Prediction.updateMany(
    {
      matchId,
      matchCycle,
      innings,
      status: 'PENDING',
    },
    {
      $set: {
        status: 'VOID',
        actualRuns: null,
        actualBucket: null,
        incompleteOver: true,
        pointsAwarded: 0,
        settledAt: new Date(),
      },
    },
  );
  return res.modifiedCount || 0;
}

/**
 * Startup recovery: finds any PENDING predictions whose over/cycle already completed
 * (e.g. if the server crashed between ball commit and settlement) and settles them.
 */
export async function recoverUnsettledPredictions(matchId) {
  const match = await Match.findOne({ matchId }).select('matchCycle currentInnings currentOver').lean();
  if (!match) return { settled: 0, voided: 0 };

  const pendingGroups = await Prediction.aggregate([
    { $match: { matchId, status: 'PENDING' } },
    {
      $group: {
        _id: { matchCycle: '$matchCycle', innings: '$innings', over: '$over' },
      },
    },
  ]);

  let settled = 0;
  let voided = 0;

  for (const grp of pendingGroups) {
    const { matchCycle, innings, over } = grp._id;
    const isPastCycle = matchCycle < match.matchCycle;
    const isPastInnings = matchCycle === match.matchCycle && innings < match.currentInnings;
    const isPastOver =
      matchCycle === match.matchCycle &&
      innings === match.currentInnings &&
      over < match.currentOver;

    if (isPastCycle || isPastInnings || isPastOver) {
      const outcome = await settleOverPredictions({ matchId, matchCycle, innings, over });
      settled += outcome.settledCount;
      voided += outcome.voidedCount;
    }
  }

  if (settled > 0 || voided > 0) {
    logger.info({ matchId, settled, voided }, 'Recovered unsettled predictions on startup');
  }
  return { settled, voided };
}
