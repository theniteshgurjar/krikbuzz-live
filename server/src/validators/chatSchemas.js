import { z } from 'zod';

export const createChatSchema = z
  .object({
    text: z
      .string({ required_error: 'Message text is required' })
      .trim()
      .min(1, 'Message cannot be empty')
      .max(300, 'Message must be at most 300 characters'),
  })
  .strip();

export const chatHistoryQuerySchema = z
  .object({
    limit: z
      .string()
      .optional()
      .transform((val) => {
        if (!val) return 50;
        const n = Number(val);
        if (!Number.isInteger(n) || n < 1) return 50;
        return Math.min(n, 100);
      }),
  })
  .strip();
