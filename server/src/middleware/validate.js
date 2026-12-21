import { AppError } from '../utils/errors.js';

/**
 * Validates a request segment (`body`, `query`, or `params`) against a Zod schema.
 * Stores parsed, stripped output on `req.validated[target]`.
 */
export function validate(schema, target = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[target] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new AppError('Validation failed', 400, 'VALIDATION_ERROR', details));
    }
    if (!req.validated) {
      req.validated = {};
    }
    req.validated[target] = result.data;
    return next();
  };
}
