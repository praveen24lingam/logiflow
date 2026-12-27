import { Router } from 'express';
import { isDatabaseUp } from '../../db/connect.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.status(200).json({
    service: 'logiflow-api',
    status: 'ok',
    database: isDatabaseUp() ? 'up' : 'down',
    queue: 'off',
    worker: 'off',
  });
});
