import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../middleware/requireRole.js';
import { getDashboardData } from './dashboard.service.js';

export function createDashboardRouter(requireAuth: RequestHandler): Router {
  const router = Router();

  router.use(requireAuth, requireRole('ADMIN'));

  router.get('/', async (_req, res) => {
    const data = await getDashboardData();
    res.status(200).json(data);
  });

  return router;
}
