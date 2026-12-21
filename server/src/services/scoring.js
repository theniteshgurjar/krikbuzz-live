import { PREDICTION_BUCKETS } from '../models/Prediction.js';

/**
 * Maps total runs in an over (including extras) to the official bucket string.
 */
export function runsToBucket(totalRuns) {
  if (totalRuns <= 5) return '0-5';
  if (totalRuns <= 10) return '6-10';
  return '11+';
}

/**
 * Official competition scoring:
 *   - Exact bucket match:    10 points
 *   - Adjacent bucket match:  3 points
 *   - Non-adjacent bucket:    0 points
 */
export function scorePredictionBucket(predictedBucket, actualRuns) {
  const actualBucket = runsToBucket(actualRuns);
  const predIndex = PREDICTION_BUCKETS.indexOf(predictedBucket);
  const actualIndex = PREDICTION_BUCKETS.indexOf(actualBucket);

  if (predIndex === -1 || actualIndex === -1) {
    return { actualBucket, pointsAwarded: 0, isExact: false, isAdjacent: false };
  }

  const distance = Math.abs(predIndex - actualIndex);
  if (distance === 0) {
    return { actualBucket, pointsAwarded: 10, isExact: true, isAdjacent: false };
  }
  if (distance === 1) {
    return { actualBucket, pointsAwarded: 3, isExact: false, isAdjacent: true };
  }
  return { actualBucket, pointsAwarded: 0, isExact: false, isAdjacent: false };
}
