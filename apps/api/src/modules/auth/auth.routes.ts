import { type CookieOptions, Router, type RequestHandler, type Response } from 'express';
import type { RateLimiters } from '../../middleware/rateLimits.js';
import type { SignedInUser } from '../../middleware/requireAuth.js';
import { createRequireOrigin } from '../../middleware/requireOrigin.js';
import { validate } from '../../middleware/validate.js';
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from './auth.schemas.js';
import {
  getUserById,
  loginUser,
  logoutSession,
  REFRESH_COOKIE_NAME,
  refreshSession,
  registerCustomer,
  type AuthConfig,
} from './auth.service.js';

export interface AuthRouterOptions {
  authConfig: AuthConfig;
  frontendOrigin: string;
  isProduction: boolean;
  requireAuth: RequestHandler;
  rateLimiters: RateLimiters;
}

function cookieOptions(isProduction: boolean, ttlDays: number): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: ttlDays * 24 * 60 * 60 * 1000,
  };
}

function clearRefreshCookie(res: Response, isProduction: boolean): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/api/auth',
  });
}

function readRefreshCookie(cookies: unknown): string | undefined {
  if (typeof cookies !== 'object' || cookies === null) return undefined;
  const value = (cookies as Record<string, unknown>)[REFRESH_COOKIE_NAME];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function createAuthRouter(options: AuthRouterOptions): Router {
  const router = Router();
  const requireOrigin = createRequireOrigin(options.frontendOrigin);

  router.post(
    '/register',
    options.rateLimiters.registerLimiter,
    validate({ body: registerSchema }),
    async (_req, res) => {
      const body = res.locals.body as RegisterInput;
      const result = await registerCustomer(body, options.authConfig);
      res.cookie(
        REFRESH_COOKIE_NAME,
        result.refreshToken,
        cookieOptions(options.isProduction, options.authConfig.refreshTokenTtlDays),
      );
      res.status(201).json({
        user: result.user,
        accessToken: result.accessToken,
      });
    },
  );

  router.post(
    '/login',
    options.rateLimiters.loginIpLimiter,
    options.rateLimiters.loginIpAndEmailLimiter,
    validate({ body: loginSchema }),
    async (_req, res) => {
      const body = res.locals.body as LoginInput;
      const result = await loginUser(body, options.authConfig);
      res.cookie(
        REFRESH_COOKIE_NAME,
        result.refreshToken,
        cookieOptions(options.isProduction, options.authConfig.refreshTokenTtlDays),
      );
      res.status(200).json({
        user: result.user,
        accessToken: result.accessToken,
      });
    },
  );

  router.post('/refresh', requireOrigin, async (req, res) => {
    const rawToken = readRefreshCookie(req.cookies);
    try {
      const result = await refreshSession(rawToken, options.authConfig);
      res.cookie(
        REFRESH_COOKIE_NAME,
        result.refreshToken,
        cookieOptions(options.isProduction, options.authConfig.refreshTokenTtlDays),
      );
      res.status(200).json({
        user: result.user,
        accessToken: result.accessToken,
      });
    } catch (err) {
      clearRefreshCookie(res, options.isProduction);
      throw err;
    }
  });

  router.post('/logout', requireOrigin, async (req, res) => {
    const rawToken = readRefreshCookie(req.cookies);
    await logoutSession(rawToken);
    clearRefreshCookie(res, options.isProduction);
    res.status(204).end();
  });

  router.get('/me', options.requireAuth, async (_req, res) => {
    const signedIn = res.locals.user as SignedInUser;
    const user = await getUserById(signedIn.id);
    res.status(200).json({ user });
  });

  return router;
}
