import pino from 'pino';

export function createLogger(level: string = process.env.LOG_LEVEL ?? 'info') {
  return pino({
    level,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'password',
        'passwordHash',
        'token',
        'accessToken',
        'refreshToken',
        'email',
        'addressLine',
      ],
      remove: true,
    },
  });
}

export const logger = createLogger();
