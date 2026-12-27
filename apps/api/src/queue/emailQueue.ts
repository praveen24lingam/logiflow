import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { logger } from '../lib/logger.js';

export interface EmailJobData {
  notificationId: string;
}

export interface EmailQueueHandle {
  queue: Queue<EmailJobData>;
  redis: Redis;
  enqueue: (notificationId: string, remainingAttempts: number) => Promise<void>;
  isReady: () => boolean;
  close: () => Promise<void>;
}

let activeHandle: EmailQueueHandle | null = null;

export function createEmailQueue(redisUrl: string, prefix: string): EmailQueueHandle {
  const redis = new Redis(redisUrl, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    lazyConnect: false,
  });

  redis.on('error', (err) => {
    logger.warn({ err: err.message }, 'Email queue Redis connection error');
  });

  const queue = new Queue<EmailJobData>('email', {
    connection: redis,
    prefix,
  });

  const enqueue = async (notificationId: string, remainingAttempts: number): Promise<void> => {
    const attempts = Math.max(1, remainingAttempts);
    await queue.add(
      'send-email',
      { notificationId },
      {
        jobId: `email-${notificationId}`,
        attempts,
        backoff: { type: 'exponential', delay: 30_000 },
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  };

  return {
    queue,
    redis,
    enqueue,
    isReady: () => redis.status === 'ready',
    close: async () => {
      await queue.close();
      await redis.quit().catch(() => redis.disconnect());
    },
  };
}

export function setActiveEmailQueue(handle: EmailQueueHandle | null): void {
  activeHandle = handle;
}

export function getActiveEmailQueueStatus(): 'up' | 'down' | 'off' {
  if (!activeHandle) return 'off';
  return activeHandle.isReady() ? 'up' : 'down';
}

export async function tryEnqueueEmail(
  notificationId: string,
  remainingAttempts: number,
): Promise<void> {
  if (!activeHandle) return;
  try {
    await activeHandle.enqueue(notificationId, remainingAttempts);
  } catch (err) {
    logger.warn(
      { notificationId, err: err instanceof Error ? err.message : String(err) },
      'Could not enqueue notification immediately; sweep will retry',
    );
  }
}
