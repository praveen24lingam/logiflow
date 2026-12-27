import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listRegisteredRoutes, type RegisteredRoute } from '../src/app.js';
import { ensureDatabase } from '../src/db/ensureDatabase.js';
import { User, type UserRole } from '../src/models/User.js';
import { createTestApp, TEST_JWT_SECRET } from './createTestApp.js';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

interface AccessRule {
  method: string;
  path: string;
  noToken: number;
  CUSTOMER: number;
  DRIVER: number;
  ADMIN: number;
}

const PUBLIC_ROUTES = new Set([
  'GET /api/health',
  'POST /api/auth/register',
  'POST /api/auth/login',
  'POST /api/auth/refresh',
  'POST /api/auth/logout',
]);

// Matches docs/API.md, section 13. New endpoints are added in the phase that builds them.
const ACCESS_TABLE: AccessRule[] = [
  {
    method: 'GET',
    path: '/api/auth/me',
    noToken: 401,
    CUSTOMER: 200,
    DRIVER: 200,
    ADMIN: 200,
  },
];

function findMissingRoutes(registered: RegisteredRoute[], rules: AccessRule[]): string[] {
  const covered = new Set(rules.map((r) => `${r.method} ${r.path}`));
  return registered
    .map((r) => `${r.method} ${r.path}`)
    .filter((key) => !PUBLIC_ROUTES.has(key) && !covered.has(key));
}

function makeToken(userId: string, role: UserRole, name: string): string {
  return jwt.sign({ sub: userId, role, name }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: 900,
  });
}

describe('access matrix', () => {
  const tokens: Record<UserRole, string> = {
    CUSTOMER: '',
    DRIVER: '',
    ADMIN: '',
  };

  beforeAll(async () => {
    await connectTestDatabase();
    await ensureDatabase();

    const customer = await User.create({
      name: 'Customer One',
      email: 'c1@logiflow.example',
      phone: '5555010001',
      passwordHash: 'hash',
      role: 'CUSTOMER',
      isDemo: false,
    });
    const driver = await User.create({
      name: 'Driver One',
      email: 'd1@logiflow.example',
      phone: '5555010002',
      passwordHash: 'hash',
      role: 'DRIVER',
      vehicleType: 'BIKE',
      vehicleNumber: 'KA 05 ZZ 0001',
      activeShipmentId: null,
      isDemo: false,
    });
    const admin = await User.create({
      name: 'Admin One',
      email: 'a1@logiflow.example',
      phone: '5555010003',
      passwordHash: 'hash',
      role: 'ADMIN',
      isDemo: false,
    });

    tokens.CUSTOMER = makeToken(customer._id.toString(), 'CUSTOMER', customer.name);
    tokens.DRIVER = makeToken(driver._id.toString(), 'DRIVER', driver.name);
    tokens.ADMIN = makeToken(admin._id.toString(), 'ADMIN', admin.name);
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  it('covers every registered non-public route', () => {
    const app = createTestApp();
    const registered = listRegisteredRoutes(app);
    const missing = findMissingRoutes(registered, ACCESS_TABLE);
    expect(missing).toEqual([]);
  });

  it('detects when a registered route is missing from the access table', () => {
    const app = createTestApp((instance) => {
      instance.get('/api/unlisted', (_req, res) => {
        res.status(200).json({ ok: true });
      });
    });
    const registered = listRegisteredRoutes(app);
    const missing = findMissingRoutes(registered, ACCESS_TABLE);
    expect(missing).toContain('GET /api/unlisted');
  });

  it('enforces role access for every row in the access table', async () => {
    const app = createTestApp();

    for (const rule of ACCESS_TABLE) {
      const noTokenRes = await request(app)[rule.method.toLowerCase() as 'get'](rule.path);
      expect(noTokenRes.status, `${rule.method} ${rule.path} (no token)`).toBe(rule.noToken);

      for (const role of ['CUSTOMER', 'DRIVER', 'ADMIN'] as const) {
        const client = request(app);
        const method = rule.method.toLowerCase() as 'get';
        const res = await client[method](rule.path).set(
          'Authorization',
          `Bearer ${tokens[role]}`,
        );
        expect(res.status, `${rule.method} ${rule.path} (${role})`).toBe(rule[role]);
      }
    }
  });
});
