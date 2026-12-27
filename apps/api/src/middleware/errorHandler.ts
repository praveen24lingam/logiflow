import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : 'unknown';

  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        requestId,
      },
    });
    return;
  }

  logger.error(
    {
      err,
      requestId,
      method: req.method,
      path: req.path,
    },
    'Unhandled request error',
  );

  const fallback = new AppError('INTERNAL_ERROR');
  res.status(fallback.status).json({
    error: {
      code: fallback.code,
      message: fallback.message,
      details: null,
      requestId,
    },
  });
}
