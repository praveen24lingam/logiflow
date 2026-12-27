import { UnrecoverableError } from 'bullmq';
import { EmailDeliveryError, type EmailConfig, sendEmail } from '../email/sendEmail.js';
import { Notification, type NotificationDoc } from '../models/Notification.js';

const LOCK_MS = 60_000;

function truncateError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return message.slice(0, 300);
}

export interface ProcessEmailResult {
  outcome: 'SKIPPED' | 'SENT' | 'RETRY' | 'FAILED';
  deliveryMode?: 'REAL' | 'DEMO';
}

export async function processEmail(
  notificationId: string,
  config: EmailConfig,
  now: Date = new Date(),
): Promise<ProcessEmailResult> {
  const lockUntil = new Date(now.getTime() + LOCK_MS);

  // Atomic claim: only one worker can hold the lock while attempts < maxAttempts.
  const claimed = await Notification.findOneAndUpdate(
    {
      _id: notificationId,
      status: 'PENDING',
      $expr: { $lt: ['$attempts', '$maxAttempts'] },
      $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }],
    },
    {
      $set: { lockedUntil: lockUntil },
      $inc: { attempts: 1 },
    },
    { returnDocument: 'after' },
  ).lean<NotificationDoc>();

  if (!claimed) {
    return { outcome: 'SKIPPED' };
  }

  try {
    const { mode } = await sendEmail(
      {
        notificationId: claimed._id.toString(),
        toEmail: claimed.toEmail,
        subject: claimed.subject,
        body: claimed.body,
      },
      config,
    );

    await Notification.updateOne(
      { _id: claimed._id },
      {
        $set: {
          status: 'SENT',
          deliveryMode: mode,
          sentAt: now,
          lockedUntil: null,
          lastError: null,
        },
      },
    );

    return { outcome: 'SENT', deliveryMode: mode };
  } catch (err) {
    const isUnrecoverable = err instanceof EmailDeliveryError && err.unrecoverable;
    const isLastAttempt = claimed.attempts >= claimed.maxAttempts;
    const finalFailure = isUnrecoverable || isLastAttempt;
    const shortError = truncateError(err);

    await Notification.updateOne(
      { _id: claimed._id },
      {
        $set: {
          status: finalFailure ? 'FAILED' : 'PENDING',
          lockedUntil: null,
          lastError: shortError,
        },
      },
    );

    if (finalFailure) {
      throw new UnrecoverableError(shortError);
    }
    throw err instanceof Error ? err : new Error(shortError);
  }
}
