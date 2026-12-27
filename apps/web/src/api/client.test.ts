import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  apiFetch,
  resetClientStateForTests,
  setAccessToken,
  WAKING_POLL_MS,
  WAKING_TIMEOUT_MS,
} from './client';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function htmlResponse(status = 200): Response {
  return new Response('<html><body>Loading...</body></html>', {
    status,
    headers: { 'Content-Type': 'text/html' },
  });
}

describe('apiFetch', () => {
  beforeEach(() => {
    resetClientStateForTests();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('triggers only one refresh when three requests receive 401 together', async () => {
    setAccessToken('expired-token');
    let refreshCalls = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/auth/refresh') {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return jsonResponse({ accessToken: 'fresh-token', user: { id: '1' } });
      }
      const auth = new Headers(init?.headers).get('Authorization');
      if (auth === 'Bearer fresh-token') {
        return jsonResponse({ ok: true, url });
      }
      return jsonResponse(
        { error: { code: 'UNAUTHENTICATED', message: 'Expired', details: null, requestId: 'r1' } },
        401,
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const results = await Promise.all([
      apiFetch<{ ok: boolean; url: string }>('/api/one'),
      apiFetch<{ ok: boolean; url: string }>('/api/two'),
      apiFetch<{ ok: boolean; url: string }>('/api/three'),
    ]);

    expect(refreshCalls).toBe(1);
    expect(results).toHaveLength(3);
    expect(results.every((r) => r.ok)).toBe(true);
  });

  it('treats an HTML response as waking and retries a GET after health is ready', async () => {
    let firstCall = true;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/health') {
        return jsonResponse({ service: 'logiflow-api', status: 'ok' });
      }
      if (firstCall) {
        firstCall = false;
        return htmlResponse(200);
      }
      return jsonResponse({ data: 'ok' });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiFetch<{ data: string }>('/api/shipments');
    expect(result).toEqual({ data: 'ok' });
    expect(fetchMock).toHaveBeenCalledWith('/api/health', expect.any(Object));
  });

  it('does not repeat a normal write after waking, but repeats booking with Idempotency-Key', async () => {
    let postCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/health') {
        return jsonResponse({ service: 'logiflow-api', status: 'ok' });
      }
      postCalls += 1;
      if (postCalls === 1) {
        return htmlResponse(503);
      }
      return jsonResponse({ created: true }, 201);
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apiFetch('/api/shipments/1/cancel', { method: 'POST' }),
    ).rejects.toMatchObject({ code: 'SERVER_WAKING' });
    expect(postCalls).toBe(1);

    postCalls = 0;
    const booked = await apiFetch<{ created: boolean }>('/api/shipments', {
      method: 'POST',
      headers: { 'Idempotency-Key': '11111111-1111-4111-8111-111111111111' },
      body: { test: true },
    });
    expect(booked).toEqual({ created: true });
    expect(postCalls).toBe(2);
  });

  it('fails with timeout error if server stays waking for 2 minutes', async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/health') {
        return htmlResponse(503);
      }
      return htmlResponse(503);
    });
    vi.stubGlobal('fetch', fetchMock);

    const promise = apiFetch('/api/shipments').catch((err: unknown) => err);

    for (let elapsed = 0; elapsed <= WAKING_TIMEOUT_MS + WAKING_POLL_MS; elapsed += WAKING_POLL_MS) {
      await vi.advanceTimersByTimeAsync(WAKING_POLL_MS);
    }

    const error = await promise;
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('SERVER_WAKE_TIMEOUT');
  });
});
