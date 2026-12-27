import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listRegisteredRoutes, type RegisteredRoute } from '../src/app.js';
import { ensureDatabase } from '../src/db/ensureDatabase.js';
import { User, type UserRole } from '../src/models/User.js';
import { createTestApp, TEST_JWT_SECRET } from './createTestApp.js';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

interface AccessRule {
  method: 'get' | 'post';
  path: string;
  requestPath?: string;
  noToken: number;
  CUSTOMER: number;
  DRIVER: number;
  ADMIN: number;
  send?: (req: request.Test) => request.Test;
}

const PUBLIC_ROUTES = new Set([
  'GET /api/health',
  'POST /api/auth/register',
  'POST /api/auth/login',
  'POST /api/auth/refresh',
  'POST /api/auth/logout',
]);

const VALID_BOOKING_BODY = {
  sender: {
    name: 'Ananya Rao',
    phone: '5555010421',
    addressLine: '14, 5th Cross, Koramangala 4th Block',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560034',
  },
  receiver: {
    name: 'Vikram Deshmukh',
    phone: '5555018836',
    addressLine: 'Flat 302, Sahyadri Apartments, Paud Road, Kothrud',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411038',
  },
  parcel: {
    description: 'Cotton sarees',
    weightGrams: 2400,
  },
};

// Matches docs/API.md, section 13. New endpoints are added in the phase that builds them.
const ACCESS_TABLE: AccessRule[] = [
  {
    method: 'get',
    path: '/api/auth/me',
    noToken: 401,
    CUSTOMER: 200,
    DRIVER: 200,
    ADMIN: 200,
  },
  {
    method: 'post',
    path: '/api/shipments',
    noToken: 401,
    CUSTOMER: 201,
    DRIVER: 403,
    ADMIN: 403,
    send: (req) => req.set('Idempotency-Key', crypto.randomUUID()).send(VALID_BOOKING_BODY),
  },
  {
    method: 'get',
    path: '/api/shipments',
    noToken: 401,
    CUSTOMER: 200,
    DRIVER: 200,
    ADMIN: 200,
  },
  {
    method: 'get',
    path: '/api/shipments/:shipmentId',
    requestPath: '/api/shipments/676400000000000000000101',
    noToken: 401,
    CUSTOMER: 404,
    DRIVER: 404,
    ADMIN: 404,
  },
];

function findMissingRoutes(registered: RegisteredRoute[], rules: AccessRule[]): string[] {
  const covered = new Set(rules.map((r) => `${r.method.toUpperCase()} ${r.path}`));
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
      const targetPath = rule.requestPath ?? rule.path;
      const noTokenClient = request(app);
      let noTokenReq = noTokenClient[rule.method](targetPath);
      if (rule.send) noTokenReq = rule.send(noTokenReq);
      const noTokenRes = await noTokenReq;
      expect(noTokenRes.status, `${rule.method.toUpperCase()} ${rule.path} (no token)`).toBe(
        rule.noToken,
      );

      for (const role of ['CUSTOMER', 'DRIVER', 'ADMIN'] as const) {
        const client = request(app);
        let req = client[rule.method](targetPath).set('Authorization', `Bearer ${tokens[role]}`);
        if (rule.send) req = rule.send(req);
        const res = await req;
        expect(res.status, `${rule.method.toUpperCase()} ${rule.path} (${role})`).toBe(rule[role]);
      }
    }
  });
});
