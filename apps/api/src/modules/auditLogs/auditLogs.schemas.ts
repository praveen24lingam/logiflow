import { z } from 'zod';
import { AUDIT_ACTIONS } from '../../models/AuditLog.js';
import { objectIdSchema } from '../shipments/shipments.schemas.js';

export const listAuditLogsQuerySchema = z
  .object({
    action: z.enum(AUDIT_ACTIONS).optional(),
    entityId: objectIdSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;
