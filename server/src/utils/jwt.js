import jwt from 'jsonwebtoken';
import { AppError } from './errors.js';

/**
 * Issues a signed JWT containing only minimal non-sensitive identity claims.
 */
export function signToken(user, env) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    env.JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: env.JWT_EXPIRES_IN,
    },
  );
}

/**
 * Verifies a Bearer JWT and returns its decoded payload.
 */
export function verifyToken(token, env) {
  try {
    return jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
    });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Authentication token has expired', 401, 'TOKEN_EXPIRED');
    }
    throw new AppError('Invalid authentication token', 401, 'INVALID_TOKEN');
  }
}
