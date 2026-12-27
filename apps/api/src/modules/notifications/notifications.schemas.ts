import { z } from 'zod';
import { NOTIFICATION_STATUSES } from '../../models/Notification.js';
import { objectIdSchema } from '../shipments/shipments.schemas.js';

export const listNotificationsQuerySchema = z
  .object({
    status: z.enum(NOTIFICATION_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const notificationIdParamsSchema = z
  .object({
    notificationId: objectIdSchema,
  })
  .strict();

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
export type NotificationIdParams = z.infer<typeof notificationIdParamsSchema>;
