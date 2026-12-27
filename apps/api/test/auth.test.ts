import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureDatabase } from '../src/db/ensureDatabase.js';
import { RefreshToken } from '../src/models/RefreshToken.js';
import { User } from '../src/models/User.js';
import { createTestApp, TEST_FRONTEND_ORIGIN, TEST_JWT_SECRET } from './createTestApp.js';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

function getSetCookie(headers: Record<string, unknown>): string {
  const raw = headers['set-cookie'];
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0];
  if (typeof raw === 'string') return raw;
  return '';
}

function cookiePair(setCookie: string): string {
  return setCookie.split(';')[0] ?? '';
}

describe('auth API', () => {
  beforeAll(async () => {
    await connectTestDatabase();
    await ensureDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await RefreshToken.deleteMany({});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('registers a customer, rejects role field, normalizes email case, and sets secure cookie attributes', async () => {
    const app = createTestApp();

    const withRole = await request(app).post('/api/auth/register').send({
      name: 'Role Attempt',
      email: 'role@logiflow.example',
      phone: '5555012345',
      password: 'a-long-password',
      role: 'ADMIN',
    });
    expect(withRole.status).toBe(400);
    expect(withRole.body.error.code).toBe('VALIDATION_ERROR');

    const res = await request(app).post('/api/auth/register').send({
      name: 'Ananya Rao',
      email: 'ANANYA@LOGIFLOW.EXAMPLE',
      phone: '5555012345',
      password: 'a-long-password',
    });

    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.user).toMatchObject({
      name: 'Ananya Rao',
      email: 'ananya@logiflow.example',
      phone: '5555012345',
      role: 'CUSTOMER',
      isDemo: false,
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.accessToken).toBeTruthy();

    const setCookie = getSetCookie(res.headers);
    expect(setCookie).toContain('lf_refresh=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    expect(setCookie).toContain('Path=/api/auth');

    const duplicate = await request(app).post('/api/auth/register').send({
      name: 'Ananya Duplicate',
      email: 'ananya@logiflow.example',
      phone: '5555012346',
      password: 'a-long-password',
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('returns the same error for wrong email and wrong password', async () => {
    const app = createTestApp();
    await request(app).post('/api/auth/register').send({
      name: 'Test User',
      email: 'same@logiflow.example',
      phone: '5555012345',
      password: 'correct-long-password',
    });

    const wrongEmail = await request(app).post('/api/auth/login').send({
      email: 'missing@logiflow.example',
      password: 'correct-long-password',
    });
    const wrongPass = await request(app).post('/api/auth/login').send({
      email: 'same@logiflow.example',
      password: 'wrong-long-password',
    });

    expect(wrongEmail.status).toBe(401);
    expect(wrongPass.status).toBe(401);
    expect(wrongEmail.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(wrongPass.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(wrongEmail.body.error.message).toBe(wrongPass.body.error.message);
  });

  it('rotates refresh token, allows reuse within 30s, and ends family after 30s', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2026-12-27T05:00:00.000Z');
    vi.setSystemTime(start);

    const app = createTestApp();
    const login = await request(app).post('/api/auth/register').send({
      name: 'Rotate User',
      email: 'rotate@logiflow.example',
      phone: '5555012345',
      password: 'a-long-password',
    });
    const firstCookie = cookiePair(getSetCookie(login.headers));

    // Refresh #1: rotates token
    const refresh1 = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TEST_FRONTEND_ORIGIN)
      .set('Cookie', firstCookie);
    expect(refresh1.status).toBe(200);
    const secondCookie = cookiePair(getSetCookie(refresh1.headers));
    expect(secondCookie).not.toBe(firstCookie);

    // Reuse firstCookie within 30 seconds -> still succeeds
    vi.setSystemTime(new Date(start.getTime() + 15_000));
    const graceRefresh = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TEST_FRONTEND_ORIGIN)
      .set('Cookie', firstCookie);
    expect(graceRefresh.status).toBe(200);
    const thirdCookie = cookiePair(getSetCookie(graceRefresh.headers));

    // Reuse firstCookie after 30 seconds -> ends entire family
    vi.setSystemTime(new Date(start.getTime() + 31_000));
    const theftRefresh = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TEST_FRONTEND_ORIGIN)
      .set('Cookie', firstCookie);
    expect(theftRefresh.status).toBe(401);
    expect(theftRefresh.body.error.code).toBe('REFRESH_TOKEN_INVALID');

    // Even the newest token in that family is now dead
    const afterRevoke = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TEST_FRONTEND_ORIGIN)
      .set('Cookie', thirdCookie);
    expect(afterRevoke.status).toBe(401);
    expect(afterRevoke.body.error.code).toBe('REFRESH_TOKEN_INVALID');
    expect(secondCookie).toBeTruthy();
  });

  it('rejects expired refresh token, logout ends session, checks Origin, and rejects expired access token', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2026-12-27T05:00:00.000Z');
    vi.setSystemTime(start);

    const app = createTestApp();
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Session User',
      email: 'session@logiflow.example',
      phone: '5555012345',
      password: 'a-long-password',
    });
    const cookie = cookiePair(getSetCookie(reg.headers));

    // Origin check
    const badOrigin = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'https://evil.example')
      .set('Cookie', cookie);
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe('ORIGIN_NOT_ALLOWED');

    // Expired access token
    const expiredAccess = jwt.sign(
      { sub: reg.body.user.id, role: 'CUSTOMER', name: 'Session User' },
      TEST_JWT_SECRET,
      { algorithm: 'HS256', expiresIn: -10 },
    );
    const meExpired = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredAccess}`);
    expect(meExpired.status).toBe(401);
    expect(meExpired.body.error.code).toBe('UNAUTHENTICATED');

    // Logout ends session on server
    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Origin', TEST_FRONTEND_ORIGIN)
      .set('Cookie', cookie);
    expect(logout.status).toBe(204);

    const afterLogout = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TEST_FRONTEND_ORIGIN)
      .set('Cookie', cookie);
    expect(afterLogout.status).toBe(401);
    expect(afterLogout.body.error.code).toBe('REFRESH_TOKEN_INVALID');

    // Expired refresh token refused
    const reg2 = await request(app).post('/api/auth/register').send({
      name: 'Expiry User',
      email: 'expiry@logiflow.example',
      phone: '5555012349',
      password: 'a-long-password',
    });
    const cookie2 = cookiePair(getSetCookie(reg2.headers));
    vi.setSystemTime(new Date(start.getTime() + 8 * 24 * 60 * 60 * 1000));
    const expiredRefresh = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TEST_FRONTEND_ORIGIN)
      .set('Cookie', cookie2);
    expect(expiredRefresh.status).toBe(401);
    expect(expiredRefresh.body.error.code).toBe('REFRESH_TOKEN_INVALID');
  });

  it('rate limits 11th failed login with Retry-After and does not count successful logins', async () => {
    const app = createTestApp();
    await request(app).post('/api/auth/register').send({
      name: 'Limit User',
      email: 'limit@logiflow.example',
      phone: '5555012345',
      password: 'correct-long-password',
    });

    // Successful logins should not consume failed-login quota
    for (let i = 0; i < 3; i++) {
      const ok = await request(app).post('/api/auth/login').send({
        email: 'limit@logiflow.example',
        password: 'correct-long-password',
      });
      expect(ok.status).toBe(200);
    }

    // 10 failed logins allowed (401)
    for (let i = 0; i < 10; i++) {
      const fail = await request(app).post('/api/auth/login').send({
        email: 'limit@logiflow.example',
        password: 'wrong-long-password',
      });
      expect(fail.status).toBe(401);
    }

    // 11th failed login is rate limited (429) with Retry-After
    const blocked = await request(app).post('/api/auth/login').send({
      email: 'limit@logiflow.example',
      password: 'wrong-long-password',
    });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    expect(blocked.headers['retry-after']).toBeTruthy();
    expect(blocked.headers['cache-control']).toBe('no-store');
  });
});
