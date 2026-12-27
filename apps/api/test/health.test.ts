import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';
import { createTestApp } from './createTestApp.js';

describe('API skeleton', () => {
  it('returns health status with X-Request-Id and Cache-Control: no-store', async () => {
    const app = createTestApp();
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      service: 'logiflow-api',
      status: 'ok',
      database: 'down',
      queue: 'off',
      worker: 'off',
    });
  });

  it('returns ROUTE_NOT_FOUND in standard error format for unknown routes', async () => {
    const app = createTestApp();
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({
      error: {
        code: 'ROUTE_NOT_FOUND',
        details: null,
        requestId: res.headers['x-request-id'],
      },
    });
  });

  it('returns INTERNAL_ERROR without leaking details on unexpected errors', async () => {
    const app = createTestApp((instance) => {
      instance.get('/api/boom', () => {
        throw new Error('secret database password leaked');
      });
    });

    const res = await request(app).get('/api/boom');

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(res.body.error.details).toBeNull();
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
    expect(JSON.stringify(res.body)).not.toContain('secret database password');
  });

  it('fails loadEnv and names the missing variable', () => {
    expect(() =>
      loadEnv({
        NODE_ENV: 'development',
        MONGODB_URI: 'mongodb://localhost:27017/logiflow?replicaSet=rs0',
      }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });
});
