import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import type { UserRole } from '../models/User.js';
import type { SignedInUser } from './requireAuth.js';

export function requireRole(...allowedRoles: UserRole[]) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const user = res.locals.user as SignedInUser | undefined;
    if (!user) {
      next(new AppError('UNAUTHENTICATED'));
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      next(new AppError('FORBIDDEN'));
      return;
    }
    next();
  };
}
