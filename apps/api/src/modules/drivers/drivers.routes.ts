import { type RequestHandler, Router } from 'express';
import type { SignedInUser } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import {
  type CreateDriverInput,
  createDriverSchema,
  type ListDriversQuery,
  listDriversQuerySchema,
} from './drivers.schemas.js';
import { createDriver, listDrivers } from './drivers.service.js';

export function createDriversRouter(requireAuth: RequestHandler): Router {
  const router = Router();

  router.use(requireAuth, requireRole('ADMIN'));

  router.get('/', validate({ query: listDriversQuerySchema }), async (_req, res) => {
    const query = res.locals.query as ListDriversQuery;
    const result = await listDrivers(query);
    res.status(200).json(result);
  });

  router.post('/', validate({ body: createDriverSchema }), async (_req, res) => {
    const actor = res.locals.user as SignedInUser;
    const body = res.locals.body as CreateDriverInput;
    const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : 'unknown';
    const result = await createDriver(body, actor, requestId);
    res.status(201).json(result);
  });

  return router;
}
