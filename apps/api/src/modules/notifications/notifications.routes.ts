import { type RequestHandler, Router } from 'express';
import type { SignedInUser } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import {
  type ListNotificationsQuery,
  listNotificationsQuerySchema,
  type NotificationIdParams,
  notificationIdParamsSchema,
} from './notifications.schemas.js';
import { listNotifications, retryNotification } from './notifications.service.js';

export function createNotificationsRouter(requireAuth: RequestHandler): Router {
  const router = Router();

  router.use(requireAuth, requireRole('ADMIN'));

  router.get('/', validate({ query: listNotificationsQuerySchema }), async (_req, res) => {
    const query = res.locals.query as ListNotificationsQuery;
    const result = await listNotifications(query);
    res.status(200).json(result);
  });

  router.post(
    '/:notificationId/retry',
    validate({ params: notificationIdParamsSchema }),
    async (_req, res) => {
      const actor = res.locals.user as SignedInUser;
      const params = res.locals.params as NotificationIdParams;
      const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : 'unknown';
      const result = await retryNotification(params.notificationId, actor, requestId);
      res.status(202).json(result);
    },
  );

  return router;
}
