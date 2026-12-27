import { loadEnv } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../db/connect.js';
import { ensureDatabase } from '../db/ensureDatabase.js';
import { logger } from '../lib/logger.js';
import { createEmailQueue } from '../queue/emailQueue.js';
import { startWorker } from './startWorker.js';

async function main(): Promise<void> {
  const env = loadEnv();
  if (!env.REDIS_URL) {
    throw new Error('REDIS_URL is required to run the standalone worker.');
  }

  await connectDatabase(env.MONGODB_URI);
  await ensureDatabase();

  const emailQueue = createEmailQueue(env.REDIS_URL, env.BULLMQ_PREFIX);
  const workerHandle = startWorker({
    redisUrl: env.REDIS_URL,
    prefix: env.BULLMQ_PREFIX,
    sweepSeconds: env.OUTBOX_SWEEP_SECONDS,
    emailConfig: {
      resendApiKey: env.RESEND_API_KEY,
      emailFrom: env.EMAIL_FROM,
      realEmailTo: env.REAL_EMAIL_TO,
    },
    emailQueue,
  });

  logger.info('Standalone LogiFlow email worker started');

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Stopping standalone worker');
    await workerHandle.stop();
    await emailQueue.close();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err: unknown) => {
  logger.fatal({ err }, 'Standalone worker failed to start');
  process.exit(1);
});
