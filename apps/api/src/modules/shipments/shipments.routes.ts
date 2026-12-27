import { type RequestHandler, Router } from 'express';
import { AppError } from '../../lib/errors.js';
import type { RateLimiters } from '../../middleware/rateLimits.js';
import type { SignedInUser } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import {
  type CreateShipmentInput,
  createShipmentSchema,
  idempotencyKeySchema,
  type ListShipmentsQuery,
  listShipmentsQuerySchema,
  type ShipmentIdParams,
  shipmentIdParamsSchema,
} from './shipments.schemas.js';
import { bookShipment, getShipmentById, listShipments } from './shipments.service.js';

export interface ShipmentsRouterOptions {
  requireAuth: RequestHandler;
  rateLimiters: RateLimiters;
}

export function createShipmentsRouter(options: ShipmentsRouterOptions): Router {
  const router = Router();

  router.use(options.requireAuth);

  router.post(
    '/',
    requireRole('CUSTOMER'),
    options.rateLimiters.bookingLimiter,
    validate({ body: createShipmentSchema }),
    async (req, res) => {
      const rawKey = req.header('idempotency-key');
      const parsedKey = idempotencyKeySchema.safeParse(rawKey);
      if (!parsedKey.success) {
        throw new AppError('IDEMPOTENCY_KEY_REQUIRED');
      }

      const user = res.locals.user as SignedInUser;
      const body = res.locals.body as CreateShipmentInput;
      const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : 'unknown';

      const result = await bookShipment(body, parsedKey.data, user, requestId);
      if (result.replayed) {
        res.setHeader('Idempotent-Replayed', 'true');
      }
      res.status(result.status).json(result.body);
    },
  );

  router.get('/', validate({ query: listShipmentsQuerySchema }), async (_req, res) => {
    const user = res.locals.user as SignedInUser;
    const query = res.locals.query as ListShipmentsQuery;
    const result = await listShipments(query, user);
    res.status(200).json(result);
  });

  router.get('/:shipmentId', validate({ params: shipmentIdParamsSchema }), async (_req, res) => {
    const user = res.locals.user as SignedInUser;
    const params = res.locals.params as ShipmentIdParams;
    const result = await getShipmentById(params.shipmentId, user);
    res.status(200).json(result);
  });

  return router;
}
