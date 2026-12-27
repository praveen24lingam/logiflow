import express, { type Express } from 'express';
import { AppError } from './lib/errors.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { healthRouter } from './modules/health/health.routes.js';

export interface CreateAppOptions {
  trustProxyHops?: number;
  configureRoutes?: (app: Express) => void;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();

  app.set('trust proxy', options.trustProxyHops ?? 0);
  app.use(requestIdMiddleware);
  app.use(express.json({ limit: '20kb' }));

  app.use('/api', healthRouter);

  if (options.configureRoutes) {
    options.configureRoutes(app);
  }

  app.use((_req, _res, next) => {
    next(new AppError('ROUTE_NOT_FOUND'));
  });

  app.use(errorHandler);

  return app;
}
