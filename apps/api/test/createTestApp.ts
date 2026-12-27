import type { Express } from 'express';
import { createApp, type AppConfig } from '../src/app.js';

export const TEST_FRONTEND_ORIGIN = 'http://localhost:5173';
export const TEST_JWT_SECRET = 'test-jwt-secret-that-is-at-least-32-chars-long';

export const TEST_APP_CONFIG: AppConfig = {
  auth: {
    jwtAccessSecret: TEST_JWT_SECRET,
    accessTokenTtlMinutes: 15,
    refreshTokenTtlDays: 7,
  },
  frontendOrigin: TEST_FRONTEND_ORIGIN,
  isProduction: false,
  trustProxyHops: 0,
};

export function createTestApp(configureRoutes?: (app: Express) => void): Express {
  return createApp({
    config: TEST_APP_CONFIG,
    configureRoutes,
  });
}
