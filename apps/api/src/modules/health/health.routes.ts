import { Router } from 'express';
import { isDatabaseUp } from '../../db/connect.js';
import { getActiveEmailQueueStatus } from '../../queue/emailQueue.js';
import { isWorkerRunning } from '../../worker/startWorker.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.status(200).json({
    service: 'logiflow-api',
    status: 'ok',
    database: isDatabaseUp() ? 'up' : 'down',
    queue: getActiveEmailQueueStatus(),
    worker: isWorkerRunning() ? 'running' : 'off',
  });
});
