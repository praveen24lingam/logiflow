const ERROR_DEFINITIONS = {
  VALIDATION_ERROR: {
    status: 400,
    message: 'Some fields need your attention.',
  },
  IDEMPOTENCY_KEY_REQUIRED: {
    status: 400,
    message: 'An Idempotency-Key UUID header is required for booking.',
  },
  INVALID_CREDENTIALS: {
    status: 401,
    message: 'Email or password is wrong. Check both and try again.',
  },
  UNAUTHENTICATED: {
    status: 401,
    message: 'Sign in to continue.',
  },
  REFRESH_TOKEN_INVALID: {
    status: 401,
    message: 'Your session ended. Sign in again.',
  },
  FORBIDDEN: {
    status: 403,
    message: 'You do not have permission to do that.',
  },
  ORIGIN_NOT_ALLOWED: {
    status: 403,
    message: 'Request origin is not allowed.',
  },
  SHIPMENT_NOT_FOUND: {
    status: 404,
    message: 'We could not find this shipment.',
  },
  DRIVER_NOT_FOUND: {
    status: 404,
    message: 'We could not find this driver.',
  },
  NOTIFICATION_NOT_FOUND: {
    status: 404,
    message: 'We could not find this notification.',
  },
  ROUTE_NOT_FOUND: {
    status: 404,
    message: 'This endpoint does not exist.',
  },
  EMAIL_TAKEN: {
    status: 409,
    message: 'An account with this email exists.',
  },
  DRIVER_BUSY: {
    status: 409,
    message: 'This driver was just assigned to another shipment. Choose a different driver.',
  },
  SHIPMENT_CHANGED: {
    status: 409,
    message: 'Another admin already changed this shipment.',
  },
  INVALID_STATUS_TRANSITION: {
    status: 409,
    message: 'This step is not allowed for the current status.',
  },
  NOTIFICATION_NOT_FAILED: {
    status: 409,
    message: 'This email is already queued or sent.',
  },
  IDEMPOTENCY_KEY_REUSED: {
    status: 422,
    message: 'This Idempotency-Key was already used with different booking details.',
  },
  RATE_LIMITED: {
    status: 429,
    message: 'Too many requests. Wait a moment and try again.',
  },
  INTERNAL_ERROR: {
    status: 500,
    message: 'An unexpected error happened. Share the request ID when reporting it.',
  },
  SERVICE_UNAVAILABLE: {
    status: 503,
    message: 'The database cannot be reached right now. Try again shortly.',
  },
} as const;

export type ErrorCode = keyof typeof ERROR_DEFINITIONS;

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: unknown;

  constructor(code: ErrorCode, options?: { message?: string; details?: unknown }) {
    const def = ERROR_DEFINITIONS[code];
    super(options?.message ?? def.message);
    this.name = 'AppError';
    this.code = code;
    this.status = def.status;
    this.details = options?.details ?? null;
  }
}
