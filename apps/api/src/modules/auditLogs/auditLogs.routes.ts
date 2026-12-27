import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import { type ListAuditLogsQuery, listAuditLogsQuerySchema } from './auditLogs.schemas.js';
import { listAuditLogs } from './auditLogs.service.js';

export function createAuditLogsRouter(requireAuth: RequestHandler): Router {
  const router = Router();

  router.use(requireAuth, requireRole('ADMIN'));

  router.get('/', validate({ query: listAuditLogsQuerySchema }), async (_req, res) => {
    const query = res.locals.query as ListAuditLogsQuery;
    const result = await listAuditLogs(query);
    res.status(200).json(result);
  });

  return router;
}
