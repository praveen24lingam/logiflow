import type { Request, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { AppError } from '../lib/errors.js';
import type { SignedInUser } from './requireAuth.js';

function sendRateLimited(req: Request, res: Response): void {
  const resetTime = (req as Request & { rateLimit?: { resetTime?: Date } }).rateLimit?.resetTime;
  const retryAfterSeconds = resetTime
    ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
    : 60;
  res.setHeader('Retry-After', String(retryAfterSeconds));

  const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : 'unknown';
  const err = new AppError('RATE_LIMITED', {
    message: `Too many requests. Try again in ${Math.ceil(retryAfterSeconds / 60)} minutes.`,
    details: { retryAfterSeconds },
  });
  res.status(err.status).json({
    error: {
      code: err.code,
      message: err.message,
      details: err.details,
      requestId,
    },
  });
}

function ipKey(req: Request): string {
  return ipKeyGenerator(req.ip ?? '127.0.0.1');
}

export function createRateLimiters() {
  const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 600,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/health' || req.path === '/api/health',
    keyGenerator: ipKey,
    handler: sendRateLimited,
  });

  const loginIpAndEmailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => {
      const rawEmail =
        typeof req.body === 'object' && req.body !== null && 'email' in req.body
          ? String((req.body as Record<string, unknown>).email ?? '')
          : '';
      return `${ipKey(req)}:${rawEmail.trim().toLowerCase()}`;
    },
    handler: sendRateLimited,
  });

  const loginIpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 50,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    keyGenerator: ipKey,
    handler: sendRateLimited,
  });

  const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: ipKey,
    handler: sendRateLimited,
  });

  const bookingLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req, res) => {
      const user = res.locals.user as SignedInUser | undefined;
      return user ? `user:${user.id}` : ipKey(req);
    },
    handler: sendRateLimited,
  });

  return {
    globalLimiter,
    loginIpAndEmailLimiter,
    loginIpLimiter,
    registerLimiter,
    bookingLimiter,
  };
}

export type RateLimiters = ReturnType<typeof createRateLimiters>;
