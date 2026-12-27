import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureDatabase } from '../src/db/ensureDatabase.js';
import * as trackingNumberMod from '../src/lib/trackingNumber.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { IdempotencyKey } from '../src/models/IdempotencyKey.js';
import { Shipment } from '../src/models/Shipment.js';
import { TrackingEvent } from '../src/models/TrackingEvent.js';
import { User } from '../src/models/User.js';
import { createTestApp, TEST_JWT_SECRET } from './createTestApp.js';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

function makeToken(userId: string, role: 'CUSTOMER' | 'ADMIN' | 'DRIVER', name: string): string {
  return jwt.sign({ sub: userId, role, name }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: 900,
  });
}

function validBookingBody(description = 'Cotton sarees') {
  return {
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
      description,
      weightGrams: 2400,
    },
  };
}

describe('booking and reading shipments', () => {
  let customerAId = '';
  let customerAToken = '';
  let customerBToken = '';

  beforeAll(async () => {
    await connectTestDatabase();
    await ensureDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await Shipment.deleteMany({});
    await TrackingEvent.deleteMany({});
    await AuditLog.deleteMany({});
    await IdempotencyKey.deleteMany({});

    const a = await User.create({
      name: 'Ananya Rao',
      email: 'ananya@logiflow.example',
      phone: '5555010421',
      passwordHash: 'hash',
      role: 'CUSTOMER',
      isDemo: false,
    });
    const b = await User.create({
      name: 'Farhan Ali',
      email: 'farhan@logiflow.example',
      phone: '5555010422',
      passwordHash: 'hash',
      role: 'CUSTOMER',
      isDemo: false,
    });

    customerAId = a._id.toString();
    customerAToken = makeToken(customerAId, 'CUSTOMER', a.name);
    customerBToken = makeToken(b._id.toString(), 'CUSTOMER', b.name);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates 1 shipment, 1 tracking event, 1 audit log, and 1 idempotency key', async () => {
    const app = createTestApp();
    const key = crypto.randomUUID();

    const res = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', key)
      .send(validBookingBody());

    expect(res.status).toBe(201);
    expect(res.headers['idempotent-replayed']).toBeUndefined();
    expect(res.body.shipment.status).toBe('BOOKED');
    expect(res.body.trackingEvents).toHaveLength(1);

    expect(await Shipment.countDocuments()).toBe(1);
    expect(await TrackingEvent.countDocuments()).toBe(1);
    expect(await AuditLog.countDocuments()).toBe(1);
    expect(await IdempotencyKey.countDocuments()).toBe(1);
  });

  it('creates exactly 1 shipment for concurrent identical requests across 20 rounds', async () => {
    for (let round = 0; round < 20; round++) {
      // Fresh app instance per round so the 30/hr booking limiter does not block round 16..20.
      const app = createTestApp();
      const key = crypto.randomUUID();
      const body = validBookingBody(`Round ${round} parcel`);

      const [first, second] = await Promise.all([
        request(app)
          .post('/api/shipments')
          .set('Authorization', `Bearer ${customerAToken}`)
          .set('Idempotency-Key', key)
          .send(body),
        request(app)
          .post('/api/shipments')
          .set('Authorization', `Bearer ${customerAToken}`)
          .set('Idempotency-Key', key)
          .send(body),
      ]);

      expect(first.status).toBe(201);
      expect(second.status).toBe(201);
      expect(first.body).toEqual(second.body);

      const countForRound = await Shipment.countDocuments({
        'parcel.description': `Round ${round} parcel`,
      });
      expect(countForRound).toBe(1);
    }

    expect(await Shipment.countDocuments()).toBe(20);
  });

  it('replays original response on retry with Idempotent-Replayed header, rejects reused key with different body, and isolates keys per user', async () => {
    const app = createTestApp();
    const key = crypto.randomUUID();

    const first = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', key)
      .send(validBookingBody('Books'));
    expect(first.status).toBe(201);

    const replay = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', key)
      .send(validBookingBody('Books'));
    expect(replay.status).toBe(201);
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(replay.body).toEqual(first.body);

    const reused = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', key)
      .send(validBookingBody('Different parcel'));
    expect(reused.status).toBe(422);
    expect(reused.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');

    const otherUser = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerBToken}`)
      .set('Idempotency-Key', key)
      .send(validBookingBody('Books'));
    expect(otherUser.status).toBe(201);
    expect(otherUser.body.shipment.id).not.toBe(first.body.shipment.id);

    const missingKey = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send(validBookingBody());
    expect(missingKey.status).toBe(400);
    expect(missingKey.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });

  it('rolls back everything when AuditLog write fails, and a retry with the same key succeeds', async () => {
    const app = createTestApp();
    const key = crypto.randomUUID();

    const spy = vi.spyOn(AuditLog, 'create').mockRejectedValueOnce(new Error('audit write failed'));

    const failed = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', key)
      .send(validBookingBody());
    expect(failed.status).toBe(500);

    expect(await Shipment.countDocuments()).toBe(0);
    expect(await TrackingEvent.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments()).toBe(0);
    expect(await IdempotencyKey.countDocuments()).toBe(0);

    spy.mockRestore();

    const retry = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', key)
      .send(validBookingBody());
    expect(retry.status).toBe(201);
    expect(await Shipment.countDocuments()).toBe(1);
    expect(await AuditLog.countDocuments()).toBe(1);
  });

  it('retries with a new tracking number on collision', async () => {
    const app = createTestApp();

    const spy = vi
      .spyOn(trackingNumberMod, 'generateTrackingNumber')
      .mockReturnValueOnce('LF1111111111')
      .mockReturnValueOnce('LF1111111111')
      .mockReturnValueOnce('LF2222222222');

    const first = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send(validBookingBody());
    expect(first.status).toBe(201);
    expect(first.body.shipment.trackingNumber).toBe('LF1111111111');

    const second = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send(validBookingBody());
    expect(second.status).toBe(201);
    expect(second.body.shipment.trackingNumber).toBe('LF2222222222');

    spy.mockRestore();
  });

  it('scopes list and detail reads per customer and validates limit', async () => {
    const app = createTestApp();

    const createdA = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerAToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send(validBookingBody('A parcel'));
    await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerBToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send(validBookingBody('B parcel'));

    const listA = await request(app)
      .get('/api/shipments')
      .set('Authorization', `Bearer ${customerAToken}`);
    expect(listA.status).toBe(200);
    expect(listA.body.total).toBe(1);
    expect(listA.body.items[0].id).toBe(createdA.body.shipment.id);

    const forbiddenRead = await request(app)
      .get(`/api/shipments/${createdA.body.shipment.id}`)
      .set('Authorization', `Bearer ${customerBToken}`);
    expect(forbiddenRead.status).toBe(404);
    expect(forbiddenRead.body.error.code).toBe('SHIPMENT_NOT_FOUND');

    const badLimit = await request(app)
      .get('/api/shipments?limit=101')
      .set('Authorization', `Bearer ${customerAToken}`);
    expect(badLimit.status).toBe(400);
    expect(badLimit.body.error.code).toBe('VALIDATION_ERROR');
  });
});
