import type { ApiErrorBody, AuthResponse } from './types';

export const WAKING_DELAY_MS = 4_000;
export const WAKING_POLL_MS = 5_000;
export const WAKING_TIMEOUT_MS = 120_000;
export const STALE_HEALTH_MS = 10 * 60 * 1000;

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown;
  readonly requestId: string | null;
  readonly retryAfterSeconds: number | null;

  constructor(params: {
    code: string;
    message: string;
    status: number;
    details?: unknown;
    requestId?: string | null;
    retryAfterSeconds?: number | null;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.code = params.code;
    this.status = params.status;
    this.details = params.details ?? null;
    this.requestId = params.requestId ?? null;
    this.retryAfterSeconds = params.retryAfterSeconds ?? null;
  }
}

export interface WakingState {
  active: boolean;
  seconds: number;
  failed: boolean;
}

type WakingListener = (state: WakingState) => void;
type SessionEndedListener = () => void;

let accessToken: string | null = null;
let lastHealthyAt = 0;
let refreshInFlight: Promise<string | null> | null = null;
let wakingTimer: ReturnType<typeof setTimeout> | null = null;
let wakingListeners = new Set<WakingListener>();
let sessionEndedListeners = new Set<SessionEndedListener>();

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function subscribeWaking(listener: WakingListener): () => void {
  wakingListeners.add(listener);
  return () => {
    wakingListeners.delete(listener);
  };
}

export function subscribeSessionEnded(listener: SessionEndedListener): () => void {
  sessionEndedListeners.add(listener);
  return () => {
    sessionEndedListeners.delete(listener);
  };
}

function emitWaking(state: WakingState): void {
  for (const listener of wakingListeners) {
    listener(state);
  }
}

function emitSessionEnded(): void {
  for (const listener of sessionEndedListeners) {
    listener();
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const err = (value as Record<string, unknown>).error;
  return typeof err === 'object' && err !== null && 'code' in err && 'message' in err;
}

function isHtmlResponse(res: Response): boolean {
  const contentType = res.headers.get('content-type') ?? '';
  return contentType.includes('text/html');
}

function isGatewayWakeStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

async function waitForServerAwake(): Promise<void> {
  const startedAt = Date.now();
  emitWaking({ active: true, seconds: 0, failed: false });

  while (Date.now() - startedAt < WAKING_TIMEOUT_MS) {
    try {
      const healthRes = await fetch('/api/health', { method: 'GET' });
      const contentType = healthRes.headers.get('content-type') ?? '';
      if (healthRes.ok && contentType.includes('application/json')) {
        const body = (await healthRes.json()) as { service?: string };
        if (body.service === 'logiflow-api') {
          lastHealthyAt = Date.now();
          emitWaking({ active: false, seconds: 0, failed: false });
          return;
        }
      }
    } catch {
      // Server still waking up; continue polling.
    }

    const elapsedSeconds = Math.floor((Date.now() - startedAt) / 1000);
    emitWaking({ active: true, seconds: elapsedSeconds, failed: false });
    await sleep(WAKING_POLL_MS);
  }

  emitWaking({
    active: true,
    seconds: Math.floor(WAKING_TIMEOUT_MS / 1000),
    failed: true,
  });
  throw new ApiError({
    code: 'SERVER_WAKE_TIMEOUT',
    message: 'The server did not answer in time. Try again in a moment.',
    status: 503,
  });
}

export async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        setAccessToken(null);
        return null;
      }
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        return null;
      }
      const data = (await res.json()) as AuthResponse;
      setAccessToken(data.accessToken);
      lastHealthyAt = Date.now();
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuth?: boolean;
  retryOnWake?: boolean;
}

function canRetryAfterWake(method: string, options: ApiFetchOptions): boolean {
  if (options.retryOnWake !== undefined) return options.retryOnWake;
  if (method === 'GET' || method === 'HEAD') return true;
  const headers = new Headers(options.headers);
  return method === 'POST' && headers.has('Idempotency-Key');
}

export function resetClientStateForTests(): void {
  accessToken = null;
  lastHealthyAt = 0;
  refreshInFlight = null;
  if (wakingTimer) {
    clearTimeout(wakingTimer);
    wakingTimer = null;
  }
  wakingListeners = new Set();
  sessionEndedListeners = new Set();
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const isWrite = method !== 'GET' && method !== 'HEAD';

  if (isWrite && lastHealthyAt > 0 && Date.now() - lastHealthyAt > STALE_HEALTH_MS) {
    await waitForServerAwake();
  }

  const perform = async (allowAuthRetry: boolean, allowWakeRetry: boolean): Promise<T> => {
    const headers = new Headers(options.headers);
    if (options.body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (!options.skipAuth && accessToken) {
      headers.set('Authorization', `Bearer ${accessToken}`);
    }

    const timer = setTimeout(() => {
      emitWaking({ active: true, seconds: 4, failed: false });
    }, WAKING_DELAY_MS);
    wakingTimer = timer;

    let response: Response;
    try {
      response = await fetch(path, {
        ...options,
        method,
        headers,
        credentials: 'same-origin',
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    } catch {
      clearTimeout(timer);
      wakingTimer = null;
      throw new ApiError({
        code: 'NETWORK_ERROR',
        message: 'Could not reach the server. Check your connection and try again.',
        status: 0,
      });
    }

    clearTimeout(timer);
    wakingTimer = null;

    if (isHtmlResponse(response)) {
      await waitForServerAwake();
      if (allowWakeRetry && canRetryAfterWake(method, options)) {
        return perform(allowAuthRetry, false);
      }
      throw new ApiError({
        code: 'SERVER_WAKING',
        message: 'The server just woke up. Try again.',
        status: 503,
      });
    }

    if (response.status === 204) {
      lastHealthyAt = Date.now();
      emitWaking({ active: false, seconds: 0, failed: false });
      return undefined as T;
    }

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');
    const payload: unknown = isJson ? await response.json().catch(() => null) : null;

    if (isGatewayWakeStatus(response.status) && !isApiErrorBody(payload)) {
      await waitForServerAwake();
      if (allowWakeRetry && canRetryAfterWake(method, options)) {
        return perform(allowAuthRetry, false);
      }
      throw new ApiError({
        code: 'SERVER_WAKING',
        message: 'The server just woke up. Try again.',
        status: response.status,
      });
    }

    lastHealthyAt = Date.now();
    emitWaking({ active: false, seconds: 0, failed: false });

    if (response.status === 401 && allowAuthRetry && !options.skipAuth) {
      const nextToken = await refreshAccessToken();
      if (nextToken) {
        return perform(false, allowWakeRetry);
      }
      emitSessionEnded();
    }

    if (!response.ok) {
      const retryHeader = response.headers.get('retry-after');
      const retryAfterSeconds = retryHeader ? Number.parseInt(retryHeader, 10) : null;

      if (isApiErrorBody(payload)) {
        throw new ApiError({
          code: payload.error.code,
          message: payload.error.message,
          status: response.status,
          details: payload.error.details,
          requestId: payload.error.requestId,
          retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : null,
        });
      }

      throw new ApiError({
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error happened. Try again.',
        status: response.status,
        retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : null,
      });
    }

    return payload as T;
  };

  return perform(true, true);
}
