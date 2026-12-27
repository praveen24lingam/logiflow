import mongoose from 'mongoose';
import { withTransaction } from '../../db/withTransaction.js';
import { AppError } from '../../lib/errors.js';
import type { SignedInUser } from '../../middleware/requireAuth.js';
import { AuditLog } from '../../models/AuditLog.js';
import {
  type DeliveryMode,
  Notification,
  type NotificationDoc,
  type NotificationStatus,
  type NotificationType,
} from '../../models/Notification.js';
import { tryEnqueueEmail } from '../../queue/emailQueue.js';
import type { ListNotificationsQuery } from './notifications.schemas.js';

export interface NotificationDto {
  id: string;
  shipmentId: string;
  trackingNumber: string;
  type: NotificationType;
  toEmail: string;
  subject: string;
  body: string;
  status: NotificationStatus;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  deliveryMode: DeliveryMode | null;
  sentAt: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

function toNotificationDto(doc: NotificationDoc): NotificationDto {
  return {
    id: doc._id.toString(),
    shipmentId: doc.shipmentId.toString(),
    trackingNumber: doc.trackingNumber,
    type: doc.type,
    toEmail: doc.toEmail,
    subject: doc.subject,
    body: doc.body,
    status: doc.status,
    attempts: doc.attempts,
    maxAttempts: doc.maxAttempts,
    lastError: doc.lastError ?? null,
    deliveryMode: doc.deliveryMode ?? null,
    sentAt: doc.sentAt ? doc.sentAt.toISOString() : null,
    isDemo: doc.isDemo,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function listNotifications(query: ListNotificationsQuery): Promise<{
  items: NotificationDto[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}> {
  const filter: Record<string, unknown> = {};
  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean<NotificationDoc[]>(),
    Notification.countDocuments(filter),
  ]);

  return {
    items: docs.map(toNotificationDto),
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.ceil(total / query.limit),
  };
}

export async function retryNotification(
  notificationId: string,
  actor: SignedInUser,
  requestId: string,
): Promise<{ notification: NotificationDto }> {
  const objectId = new mongoose.Types.ObjectId(notificationId);
  let updatedDoc: NotificationDoc | null = null;

  await withTransaction(async (session) => {
    const existing = await Notification.findById(objectId)
      .session(session)
      .lean<NotificationDoc>();
    if (!existing) {
      throw new AppError('NOTIFICATION_NOT_FOUND');
    }
    if (existing.status !== 'FAILED') {
      throw new AppError('NOTIFICATION_NOT_FAILED', {
        details: { status: existing.status },
      });
    }

    const updated = await Notification.findOneAndUpdate(
      { _id: objectId, status: 'FAILED' },
      {
        $set: {
          status: 'PENDING',
          attempts: 0,
          lockedUntil: null,
          lastError: null,
        },
      },
      { session, returnDocument: 'after' },
    ).lean<NotificationDoc>();

    if (!updated) {
      const latest = await Notification.findById(objectId)
        .session(session)
        .lean<NotificationDoc>();
      throw new AppError('NOTIFICATION_NOT_FAILED', {
        details: { status: latest?.status ?? existing.status },
      });
    }

    await AuditLog.create(
      [
        {
          action: 'NOTIFICATION_RETRIED',
          actor: {
            userId: new mongoose.Types.ObjectId(actor.id),
            role: actor.role,
            name: actor.name,
          },
          entityType: 'NOTIFICATION',
          entityId: objectId,
          entityLabel: existing.trackingNumber,
          before: { status: existing.status, attempts: existing.attempts },
          after: { status: 'PENDING', attempts: 0 },
          requestId,
          createdAt: new Date(),
        },
      ],
      { session },
    );

    updatedDoc = updated;
  });

  if (!updatedDoc) {
    throw new AppError('INTERNAL_ERROR');
  }

  const finalDoc = updatedDoc as NotificationDoc;
  await tryEnqueueEmail(finalDoc._id.toString(), finalDoc.maxAttempts);

  return { notification: toNotificationDto(finalDoc) };
}
