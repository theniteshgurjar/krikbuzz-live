import pino from 'pino';

export function createLogger(level = process.env.LOG_LEVEL || 'info') {
  return pino({
    level: process.env.NODE_ENV === 'test' ? 'silent' : level,
    redact: {
      paths: [
        'req.headers.authorization',
        'password',
        'passwordHash',
        'token',
        '*.password',
        '*.passwordHash',
        '*.token',
        '*.apiKey',
        '*.jwtSecret',
      ],
      censor: '[REDACTED]',
    },
    base: { service: 'krikbuzz-live' },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

export const logger = createLogger();
