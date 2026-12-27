import { Worker } from 'bullmq';
import { Redis } from 'ioredis';
import type { EmailConfig } from '../email/sendEmail.js';
import { logger } from '../lib/logger.js';
import { type EmailJobData, type EmailQueueHandle } from '../queue/emailQueue.js';
import { processEmail } from './processEmail.js';
import { runOutboxSweep } from './sweep.js';

let workerRunning = false;

export function isWorkerRunning(): boolean {
  return workerRunning;
}

export interface StartWorkerOptions {
  redisUrl: string;
  prefix: string;
  sweepSeconds: number;
  emailConfig: EmailConfig;
  emailQueue: EmailQueueHandle;
}

export interface WorkerHandle {
  stop: () => Promise<void>;
}

export function startWorker(options: StartWorkerOptions): WorkerHandle {
  const connection = new Redis(options.redisUrl, {
    maxRetriesPerRequest: null,
  });

  connection.on('error', (err) => {
    logger.warn({ err: err.message }, 'Email worker Redis connection error');
  });

  const worker = new Worker<EmailJobData>(
    'email',
    async (job) => {
      await processEmail(job.data.notificationId, options.emailConfig);
    },
    {
      connection,
      prefix: options.prefix,
      concurrency: 2,
    },
  );

  worker.on('failed', (job, err) => {
    logger.warn(
      { jobId: job?.id, err: err.message },
      'Email job failed',
    );
  });

  workerRunning = true;

  const sweep = () => {
    void runOutboxSweep(options.emailQueue.enqueue).catch((err: unknown) => {
      logger.warn({ err: err instanceof Error ? err.message : String(err) }, 'Outbox sweep failed');
    });
  };

  sweep();
  const interval = setInterval(sweep, options.sweepSeconds * 1000);
  interval.unref();

  return {
    stop: async () => {
      clearInterval(interval);
      workerRunning = false;
      await worker.close();
      await connection.quit().catch(() => connection.disconnect());
    },
  };
}
