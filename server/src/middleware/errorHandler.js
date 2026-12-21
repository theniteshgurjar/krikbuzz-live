import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
}

export function errorHandler(err, req, res, _next) {
  // Handle malformed JSON request bodies from express.json()
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Invalid JSON payload',
      code: 'INVALID_JSON',
    });
  }

  // Handle payload too large
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'Request payload is too large',
      code: 'PAYLOAD_TOO_LARGE',
    });
  }

  // Handle MongoDB duplicate key errors safely
  if (err?.code === 11000) {
    return res.status(409).json({
      error: 'Resource already exists',
      code: 'DUPLICATE_KEY',
    });
  }

  // Handle Mongoose cast errors (e.g., invalid ObjectId)
  if (err?.name === 'CastError') {
    return res.status(400).json({
      error: 'Invalid identifier format',
      code: 'INVALID_ID',
    });
  }

  if (err instanceof AppError) {
    const body = {
      error: err.message,
      code: err.code,
    };
    if (err.details) {
      body.details = err.details;
    }
    return res.status(err.statusCode).json(body);
  }

  logger.error(
    { err, method: req.method, path: req.originalUrl },
    'Unhandled server error',
  );

  return res.status(500).json({
    error: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}
