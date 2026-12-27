import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from '../lib/errors.js';
import { USER_ROLES, type UserRole } from '../models/User.js';

export interface SignedInUser {
  id: string;
  role: UserRole;
  name: string;
}

interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  name: string;
}

function isAccessTokenPayload(value: unknown): value is AccessTokenPayload {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.sub === 'string' &&
    typeof record.name === 'string' &&
    typeof record.role === 'string' &&
    (USER_ROLES as readonly string[]).includes(record.role)
  );
}

export function createRequireAuth(jwtAccessSecret: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const header = req.header('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      next(new AppError('UNAUTHENTICATED'));
      return;
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      next(new AppError('UNAUTHENTICATED'));
      return;
    }

    try {
      const decoded = jwt.verify(token, jwtAccessSecret, { algorithms: ['HS256'] });
      if (!isAccessTokenPayload(decoded)) {
        next(new AppError('UNAUTHENTICATED'));
        return;
      }
      const user: SignedInUser = {
        id: decoded.sub,
        role: decoded.role,
        name: decoded.name,
      };
      res.locals.user = user;
      next();
    } catch {
      next(new AppError('UNAUTHENTICATED'));
    }
  };
}
