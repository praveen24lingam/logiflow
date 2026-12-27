import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { UnrecoverableError } from 'bullmq';
import { ensureDatabase } from '../src/db/ensureDatabase.js';
import { Notification } from '../src/models/Notification.js';
import { Shipment } from '../src/models/Shipment.js';
import { User } from '../src/models/User.js';
import { processEmail } from '../src/worker/processEmail.js';
import { runOutboxSweep } from '../src/worker/sweep.js';
import { createTestApp, TEST_JWT_SECRET } from './createTestApp.js';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

function makeToken(userId: string, role: 'CUSTOMER' | 'ADMIN' | 'DRIVER', name: string): string {
  return jwt.sign({ sub: userId, role, name }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: 900,
  });
}

function bookingPayload() {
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
      addressLine: 'Flat 302, Sahyadri Apartments, Paud Road',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411038',
    },
    parcel: { description: 'Books', weightGrams: 1000 },
  };
}

describe('notification outbox and email worker', () => {
  let customerToken = '';
  let adminToken = '';
  let driver1Id = '';
  let driver1Token = '';
  let driver2Id = '';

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
    await Notification.deleteMany({});

    const customer = await User.create({
      name: 'Ananya Rao',
      email: 'ananya@logiflow.example',
      phone: '5555010421',
      passwordHash: 'hash',
      role: 'CUSTOMER',
      isDemo: false,
    });
    const admin = await User.create({
      name: 'Priya Nair',
      email: 'priya@logiflow.example',
      phone: '5555000001',
      passwordHash: 'hash',
      role: 'ADMIN',
      isDemo: false,
    });
    const d1 = await User.create({
      name: 'Imran Shaikh',
      email: 'd1@logiflow.example',
      phone: '5555020001',
      passwordHash: 'hash',
      role: 'DRIVER',
      vehicleType: 'BIKE',
      vehicleNumber: 'KA 05 ZZ 0001',
      activeShipmentId: null,
      isDemo: false,
    });
    const d2 = await User.create({
      name: 'Sunita Pawar',
      email: 'd2@logiflow.example',
      phone: '5555020002',
      passwordHash: 'hash',
      role: 'DRIVER',
      vehicleType: 'VAN',
      vehicleNumber: 'KA 05 ZZ 0002',
      activeShipmentId: null,
      isDemo: false,
    });

    customerToken = makeToken(customer._id.toString(), 'CUSTOMER', customer.name);
    adminToken = makeToken(admin._id.toString(), 'ADMIN', admin.name);
    driver1Id = d1._id.toString();
    driver1Token = makeToken(driver1Id, 'DRIVER', d1.name);
    driver2Id = d2._id.toString();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes PENDING notifications on booking and status changes, skips reassignment, and rolls back on failure', async () => {
    const app = createTestApp();

    // Failure in Notification.create rolls back the booking
    const spy = vi.spyOn(Notification, 'create').mockRejectedValueOnce(new Error('outbox down'));
    const failedBook = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send(bookingPayload());
    expect(failedBook.status).toBe(500);
    expect(await Shipment.countDocuments()).toBe(0);
    spy.mockRestore();

    // Book -> 1 notification
    const booked = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send(bookingPayload());
    expect(booked.status).toBe(201);
    const shipmentId = booked.body.shipment.id as string;
    expect(await Notification.countDocuments({ shipmentId })).toBe(1);

    // Assign -> +1 notification
    await request(app)
      .post(`/api/shipments/${shipmentId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ driverId: driver1Id, expectedDriverId: null });
    expect(await Notification.countDocuments({ shipmentId })).toBe(2);

    // Reassign -> NO extra notification
    await request(app)
      .post(`/api/shipments/${shipmentId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ driverId: driver2Id, expectedDriverId: driver1Id });
    expect(await Notification.countDocuments({ shipmentId })).toBe(2);

    // Assign back to driver 1 for status checks (still no extra notification)
    await request(app)
      .post(`/api/shipments/${shipmentId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ driverId: driver1Id, expectedDriverId: driver2Id });
    expect(await Notification.countDocuments({ shipmentId })).toBe(2);

    // Pickup twice -> only 1 PICKED_UP notification
    await request(app)
      .post(`/api/shipments/${shipmentId}/status`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ status: 'PICKED_UP' });
    await request(app)
      .post(`/api/shipments/${shipmentId}/status`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ status: 'PICKED_UP' });
    expect(await Notification.countDocuments({ shipmentId, type: 'SHIPMENT_PICKED_UP' })).toBe(1);
  });

  it('processEmail handles DEMO mode, REAL Resend idempotency key, locks, concurrency, and failures', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const demoNotif = await Notification.create({
      shipmentId: new mongoose.Types.ObjectId(),
      trackingNumber: 'LF1111111111',
      type: 'SHIPMENT_BOOKED',
      toEmail: 'customer@logiflow.example',
      subject: 'Test demo',
      body: 'Body',
      status: 'PENDING',
      attempts: 0,
      maxAttempts: 5,
      isDemo: true,
    });

    // Demo recipient never makes a network call
    const demoRes = await processEmail(demoNotif._id.toString(), {
      emailFrom: 'LogiFlow <onboarding@resend.dev>',
      resendApiKey: 'test-key',
      realEmailTo: 'owner@real.example',
    });
    expect(demoRes).toEqual({ outcome: 'SENT', deliveryMode: 'DEMO' });
    expect(fetchSpy).not.toHaveBeenCalled();

    // Already SENT is skipped
    const skipped = await processEmail(demoNotif._id.toString(), {
      emailFrom: 'LogiFlow <onboarding@resend.dev>',
    });
    expect(skipped).toEqual({ outcome: 'SKIPPED' });

    // Real delivery sends Idempotency-Key header, and two concurrent runs send once
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ id: 'e1' }), { status: 200 }));
    const realNotif = await Notification.create({
      shipmentId: new mongoose.Types.ObjectId(),
      trackingNumber: 'LF2222222222',
      type: 'SHIPMENT_BOOKED',
      toEmail: 'owner@real.example',
      subject: 'Test real',
      body: 'Body',
      status: 'PENDING',
      attempts: 0,
      maxAttempts: 5,
      isDemo: false,
    });

    const [r1, r2] = await Promise.all([
      processEmail(realNotif._id.toString(), {
        emailFrom: 'LogiFlow <onboarding@resend.dev>',
        resendApiKey: 'test-key',
        realEmailTo: 'owner@real.example',
      }),
      processEmail(realNotif._id.toString(), {
        emailFrom: 'LogiFlow <onboarding@resend.dev>',
        resendApiKey: 'test-key',
        realEmailTo: 'owner@real.example',
      }),
    ]);
    const outcomes = [r1.outcome, r2.outcome].sort();
    expect(outcomes).toEqual(['SENT', 'SKIPPED']);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const callInit = fetchSpy.mock.calls[0]?.[1];
    expect((callInit?.headers as Record<string, string>)['Idempotency-Key']).toBe(
      `notification-${realNotif._id.toString()}`,
    );

    // Temporary 500 error keeps PENDING; 5th error sets FAILED
    fetchSpy.mockResolvedValue(new Response('server down', { status: 500 }));
    const retryNotif = await Notification.create({
      shipmentId: new mongoose.Types.ObjectId(),
      trackingNumber: 'LF3333333333',
      type: 'SHIPMENT_BOOKED',
      toEmail: 'owner@real.example',
      subject: 'Retry test',
      body: 'Body',
      status: 'PENDING',
      attempts: 3,
      maxAttempts: 5,
      isDemo: false,
    });

    await expect(
      processEmail(retryNotif._id.toString(), {
        emailFrom: 'LogiFlow <onboarding@resend.dev>',
        resendApiKey: 'test-key',
        realEmailTo: 'owner@real.example',
      }),
    ).rejects.toThrow();
    expect((await Notification.findById(retryNotif._id).lean())?.status).toBe('PENDING');

    await expect(
      processEmail(retryNotif._id.toString(), {
        emailFrom: 'LogiFlow <onboarding@resend.dev>',
        resendApiKey: 'test-key',
        realEmailTo: 'owner@real.example',
      }),
    ).rejects.toBeInstanceOf(UnrecoverableError);
    expect((await Notification.findById(retryNotif._id).lean())?.status).toBe('FAILED');

    // HTTP 403 sets FAILED immediately on attempt 1
    fetchSpy.mockResolvedValue(new Response('forbidden', { status: 403 }));
    const forbiddenNotif = await Notification.create({
      shipmentId: new mongoose.Types.ObjectId(),
      trackingNumber: 'LF4444444444',
      type: 'SHIPMENT_BOOKED',
      toEmail: 'owner@real.example',
      subject: '403 test',
      body: 'Body',
      status: 'PENDING',
      attempts: 0,
      maxAttempts: 5,
      isDemo: false,
    });

    await expect(
      processEmail(forbiddenNotif._id.toString(), {
        emailFrom: 'LogiFlow <onboarding@resend.dev>',
        resendApiKey: 'test-key',
        realEmailTo: 'owner@real.example',
      }),
    ).rejects.toBeInstanceOf(UnrecoverableError);
    expect((await Notification.findById(forbiddenNotif._id).lean())?.status).toBe('FAILED');

    // Active lock skipped; expired lock taken over
    const futureLock = await Notification.create({
      shipmentId: new mongoose.Types.ObjectId(),
      trackingNumber: 'LF5555555555',
      type: 'SHIPMENT_BOOKED',
      toEmail: 'customer@logiflow.example',
      subject: 'Locked',
      body: 'Body',
      status: 'PENDING',
      attempts: 1,
      maxAttempts: 5,
      lockedUntil: new Date(Date.now() + 30_000),
      isDemo: true,
    });
    expect(
      (await processEmail(futureLock._id.toString(), { emailFrom: 'LogiFlow <onboarding@resend.dev>' }))
        .outcome,
    ).toBe('SKIPPED');

    await Notification.updateOne(
      { _id: futureLock._id },
      { $set: { lockedUntil: new Date(Date.now() - 10_000) } },
    );
    expect(
      (await processEmail(futureLock._id.toString(), { emailFrom: 'LogiFlow <onboarding@resend.dev>' }))
        .outcome,
    ).toBe('SENT');
  });

  it('sweep marks stuck PENDING records as FAILED and enqueues remaining PENDING records', async () => {
    const stuck = await Notification.create({
      shipmentId: new mongoose.Types.ObjectId(),
      trackingNumber: 'LF6666666666',
      type: 'SHIPMENT_BOOKED',
      toEmail: 'customer@logiflow.example',
      subject: 'Stuck',
      body: 'Body',
      status: 'PENDING',
      attempts: 5,
      maxAttempts: 5,
      lockedUntil: new Date(Date.now() - 5_000),
      isDemo: true,
    });
    const waiting = await Notification.create({
      shipmentId: new mongoose.Types.ObjectId(),
      trackingNumber: 'LF7777777777',
      type: 'SHIPMENT_BOOKED',
      toEmail: 'customer@logiflow.example',
      subject: 'Waiting',
      body: 'Body',
      status: 'PENDING',
      attempts: 1,
      maxAttempts: 5,
      isDemo: true,
    });

    const enqueuedIds: string[] = [];
    const result = await runOutboxSweep(async (id) => {
      enqueuedIds.push(id);
    });

    expect(result).toEqual({ markedFailed: 1, enqueued: 1 });
    expect((await Notification.findById(stuck._id).lean())?.status).toBe('FAILED');
    expect(enqueuedIds).toEqual([waiting._id.toString()]);
  });
});
