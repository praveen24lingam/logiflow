import { logger } from '../lib/logger.js';
import { Notification, type NotificationDoc } from '../models/Notification.js';

export type EnqueueFn = (notificationId: string, remainingAttempts: number) => Promise<void>;

export interface SweepResult {
  markedFailed: number;
  enqueued: number;
}

export async function runOutboxSweep(
  enqueue: EnqueueFn,
  now: Date = new Date(),
): Promise<SweepResult> {
  // 1. Mark PENDING records with no attempts left and no active lock as FAILED.
  const failedUpdate = await Notification.updateMany(
    {
      status: 'PENDING',
      $expr: { $gte: ['$attempts', '$maxAttempts'] },
      $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }],
    },
    {
      $set: {
        status: 'FAILED',
        lockedUntil: null,
        lastError: 'The worker stopped during the last attempt',
      },
    },
  );

  // 2. Re-enqueue the 100 oldest PENDING notifications that still have attempts left.
  const pending = await Notification.find({
    status: 'PENDING',
    $expr: { $lt: ['$attempts', '$maxAttempts'] },
  })
    .sort({ createdAt: 1 })
    .limit(100)
    .lean<NotificationDoc[]>();

  let enqueued = 0;
  for (const record of pending) {
    const remaining = record.maxAttempts - record.attempts;
    try {
      await enqueue(record._id.toString(), remaining);
      enqueued += 1;
    } catch (err) {
      logger.warn(
        {
          notificationId: record._id.toString(),
          err: err instanceof Error ? err.message : String(err),
        },
        'Sweep could not enqueue notification',
      );
    }
  }

  return {
    markedFailed: failedUpdate.modifiedCount,
    enqueued,
  };
}
