import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { AppError } from '../utils/errors.js';
import { verifyToken } from '../utils/jwt.js';

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1].trim()) {
    return null;
  }
  return parts[1].trim();
}

/**
 * Requires a valid JWT Bearer token and attaches the current User document to `req.user`.
 */
export function createAuthenticate(env) {
  return async (req, _res, next) => {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new AppError('Authentication required', 401, 'AUTH_REQUIRED'));
    }

    const payload = verifyToken(token, env);
    if (!payload.sub || !mongoose.isValidObjectId(payload.sub)) {
      return next(new AppError('Invalid authentication token', 401, 'INVALID_TOKEN'));
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      return next(new AppError('User account not found', 401, 'INVALID_TOKEN'));
    }

    // Re-read authoritative role from DB so revoked/changed roles take effect immediately.
    req.user = user;
    return next();
  };
}

/**
 * Populates `req.user` when a valid Bearer token is present; silently continues otherwise.
 */
export function createOptionalAuth(env) {
  return async (req, _res, next) => {
    const token = extractBearerToken(req);
    if (!token) return next();
    try {
      const payload = verifyToken(token, env);
      if (payload.sub && mongoose.isValidObjectId(payload.sub)) {
        req.user = await User.findById(payload.sub);
      }
    } catch {
      // Ignore invalid token on optional public routes.
    }
    return next();
  };
}

/**
 * Enforces server-side role-based access control.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'AUTH_REQUIRED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('Insufficient permissions', 403, 'FORBIDDEN'));
    }
    return next();
  };
}
