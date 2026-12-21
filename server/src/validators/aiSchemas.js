import { z } from 'zod';

export const askQuestionSchema = z
  .object({
    question: z
      .string({ required_error: 'Question is required' })
      .trim()
      .min(2, 'Question is too short')
      .max(300, 'Question must be at most 300 characters'),
  })
  .strip();
