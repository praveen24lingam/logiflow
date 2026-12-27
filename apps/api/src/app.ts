import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { createDocsRouter } from './docs/openapi.js';
import { AppError } from './lib/errors.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createRateLimiters } from './middleware/rateLimits.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createRequireAuth } from './middleware/requireAuth.js';
import { createAuditLogsRouter } from './modules/auditLogs/auditLogs.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import type { AuthConfig } from './modules/auth/auth.service.js';
import { createDashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { createDriversRouter } from './modules/drivers/drivers.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { createNotificationsRouter } from './modules/notifications/notifications.routes.js';
import { createShipmentsRouter } from './modules/shipments/shipments.routes.js';

export interface AppConfig {
  auth: AuthConfig;
  frontendOrigin: string;
  isProduction: boolean;
  trustProxyHops: number;
}

export interface CreateAppOptions {
  config: AppConfig;
  configureRoutes?: (app: Express) => void;
}

export interface RegisteredRoute {
  method: string;
  path: string;
}

export function createApp(options: CreateAppOptions): Express {
  const { config } = options;
  const app = express();
  const rateLimiters = createRateLimiters();
  const requireAuth = createRequireAuth(config.auth.jwtAccessSecret);

  app.set('trust proxy', config.trustProxyHops);
  app.use(helmet());
  app.use(requestIdMiddleware);
  app.use(cookieParser());
  app.use(express.json({ limit: '20kb' }));
  app.use(rateLimiters.globalLimiter);

  app.use('/api', healthRouter);
  app.use('/api', createDocsRouter());
  app.use(
    '/api/auth',
    createAuthRouter({
      authConfig: config.auth,
      frontendOrigin: config.frontendOrigin,
      isProduction: config.isProduction,
      requireAuth,
      rateLimiters,
    }),
  );

  app.use(
    '/api/shipments',
    createShipmentsRouter({
      requireAuth,
      rateLimiters,
    }),
  );
  app.use('/api/drivers', createDriversRouter(requireAuth));
  app.use('/api/notifications', createNotificationsRouter(requireAuth));
  app.use('/api/audit-logs', createAuditLogsRouter(requireAuth));
  app.use('/api/dashboard', createDashboardRouter(requireAuth));

  if (options.configureRoutes) {
    options.configureRoutes(app);
  }

  app.use((_req, _res, next) => {
    next(new AppError('ROUTE_NOT_FOUND'));
  });

  app.use(errorHandler);

  return app;
}

interface RouterLayer {
  route?: {
    path: string | string[];
    methods: Record<string, boolean>;
  };
  name?: string;
  handle?: {
    stack?: RouterLayer[];
  };
  matchers?: Array<(path: string) => { path: string } | false>;
}

const KNOWN_PREFIXES = [
  '/api/auth',
  '/api/shipments',
  '/api/drivers',
  '/api/notifications',
  '/api/audit-logs',
  '/api/dashboard',
  '/api',
];

function extractLayerPrefix(layer: RouterLayer): string {
  if (layer.matchers) {
    for (const prefix of KNOWN_PREFIXES) {
      for (const matcher of layer.matchers) {
        const result = matcher(prefix);
        if (result && result.path === prefix) {
          return prefix;
        }
      }
    }
  }
  return '';
}

function collectRoutes(stack: RouterLayer[], prefix: string, out: RegisteredRoute[]): void {
  for (const layer of stack) {
    if (layer.route) {
      const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      const methods = Object.keys(layer.route.methods).filter((m) => layer.route?.methods[m]);
      for (const routePath of paths) {
        const fullPath = `${prefix}${routePath === '/' ? '' : routePath}` || '/';
        for (const method of methods) {
          out.push({ method: method.toUpperCase(), path: fullPath });
        }
      }
    } else if (layer.handle && Array.isArray(layer.handle.stack)) {
      const childPrefix = `${prefix}${extractLayerPrefix(layer)}`;
      collectRoutes(layer.handle.stack, childPrefix, out);
    }
  }
}

export function listRegisteredRoutes(app: Express): RegisteredRoute[] {
  // Express 5 exposes the root router on `app.router` (not in @types/express v5 yet).
  const appWithRouter = app as Express & { router?: { stack?: RouterLayer[] } };
  const stack = appWithRouter.router?.stack ?? [];
  const routes: RegisteredRoute[] = [];
  collectRoutes(stack, '', routes);
  return routes;
}
