import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors.js';

export function createRequireOrigin(allowedOrigin: string) {
  const normalizedAllowed = allowedOrigin.replace(/\/+$/, '');

  return (req: Request, _res: Response, next: NextFunction): void => {
    const origin = req.header('origin');
    if (!origin || origin.replace(/\/+$/, '') !== normalizedAllowed) {
      next(new AppError('ORIGIN_NOT_ALLOWED'));
      return;
    }
    next();
  };
}
