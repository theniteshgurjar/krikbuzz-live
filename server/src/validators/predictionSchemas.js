import { z } from 'zod';
import { PREDICTION_BUCKETS } from '../models/Prediction.js';

export const createPredictionSchema = z
  .object({
    innings: z.coerce.number().int().min(1).max(2),
    over: z.coerce.number().int().min(1).max(20),
    bucket: z.enum(PREDICTION_BUCKETS),
    // Optional guard sent by frontend so stale tabs cannot target a rolled-over fixture.
    matchCycle: z.coerce.number().int().min(1).optional(),
  })
  .strip();
