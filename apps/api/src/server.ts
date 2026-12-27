import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './db/connect.js';
import { ensureDatabase } from './db/ensureDatabase.js';
import { logger } from './lib/logger.js';
import {
  createEmailQueue,
  type EmailQueueHandle,
  setActiveEmailQueue,
} from './queue/emailQueue.js';
import { startWorker, type WorkerHandle } from './worker/startWorker.js';

async function main(): Promise<void> {
  const env = loadEnv();

  await connectDatabase(env.MONGODB_URI);
  await ensureDatabase();
  logger.info('Connected to MongoDB and ensured collections and indexes');

  let emailQueue: EmailQueueHandle | null = null;
  let workerHandle: WorkerHandle | null = null;

  if (env.REDIS_URL) {
    emailQueue = createEmailQueue(env.REDIS_URL, env.BULLMQ_PREFIX);
    setActiveEmailQueue(emailQueue);
    if (env.RUN_WORKER_IN_API) {
      workerHandle = startWorker({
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
    }
  }

  const app = createApp({
    config: {
      auth: {
        jwtAccessSecret: env.JWT_ACCESS_SECRET,
        accessTokenTtlMinutes: env.ACCESS_TOKEN_TTL_MINUTES,
        refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
      },
      frontendOrigin: env.FRONTEND_ORIGIN,
      isProduction: env.NODE_ENV === 'production',
      trustProxyHops: env.TRUST_PROXY_HOPS,
    },
  });

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'LogiFlow API listening');
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down gracefully');

    const forceTimer = setTimeout(() => {
      logger.error('Forced shutdown after 20s timeout');
      process.exit(1);
    }, 20_000);
    forceTimer.unref();

    server.close(async (closeErr) => {
      if (closeErr) {
        logger.error({ err: closeErr }, 'Error closing HTTP server');
      }
      try {
        if (workerHandle) {
          await workerHandle.stop();
        }
        if (emailQueue) {
          setActiveEmailQueue(null);
          await emailQueue.close();
        }
        await disconnectDatabase();
        logger.info('Disconnected cleanly');
        process.exit(closeErr ? 1 : 0);
      } catch (dbErr) {
        logger.error({ err: dbErr }, 'Error during graceful shutdown');
        process.exit(1);
      }
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err: unknown) => {
  logger.fatal({ err }, 'Failed to start LogiFlow API');
  process.exit(1);
});
