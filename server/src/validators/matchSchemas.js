import { z } from 'zod';

export const matchIdParamsSchema = z.object({
  id: z.string().trim().min(1).max(40),
});

export const ballsQuerySchema = z
  .object({
    since: z
      .string()
      .optional()
      .transform((val, ctx) => {
        if (val === undefined || val === '') return 0;
        if (!/^\d+$/.test(val)) {
          ctx.addIssue({
            code: 'custom',
            message: 'since must be a non-negative integer',
          });
          return z.NEVER;
        }
        return Number(val);
      }),
  })
  .strip();

export const simulateBodySchema = z
  .object({
    count: z.coerce.number().int().min(1).max(6).default(1),
  })
  .strip();
