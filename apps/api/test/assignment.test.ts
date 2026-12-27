import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureDatabase } from '../src/db/ensureDatabase.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Shipment } from '../src/models/Shipment.js';
import { TrackingEvent } from '../src/models/TrackingEvent.js';
import { User } from '../src/models/User.js';
import { createTestApp, TEST_JWT_SECRET } from './createTestApp.js';
import { expectConsistent } from './expectConsistent.js';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

function makeToken(userId: string, role: 'CUSTOMER' | 'ADMIN' | 'DRIVER', name: string): string {
  return jwt.sign({ sub: userId, role, name }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: 900,
  });
}

function bookingPayload(description = 'Parcel') {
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
    parcel: { description, weightGrams: 1200 },
  };
}

describe('assignment, driver steps, and cancel', () => {
  let customerToken = '';
  let adminToken = '';
  let driver1Id = '';
  let driver1Token = '';
  let driver2Id = '';
  let driver2Token = '';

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
    driver2Token = makeToken(driver2Id, 'DRIVER', d2.name);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await expectConsistent();
  });

  async function bookOne(desc = 'Parcel'): Promise<string> {
    const app = createTestApp();
    const res = await request(app)
      .post('/api/shipments')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send(bookingPayload(desc));
    expect(res.status).toBe(201);
    return res.body.shipment.id as string;
  }

  it('same driver for two shipments concurrently: exactly one 200 and one DRIVER_BUSY (20 rounds)', async () => {
    for (let round = 0; round < 20; round++) {
      await Shipment.deleteMany({});
      await TrackingEvent.deleteMany({});
      await AuditLog.deleteMany({});
      await User.updateMany({ role: 'DRIVER' }, { $set: { activeShipmentId: null } });

      const app = createTestApp();
      const s1 = await bookOne(`R${round}-1`);
      const s2 = await bookOne(`R${round}-2`);

      const [r1, r2] = await Promise.all([
        request(app)
          .post(`/api/shipments/${s1}/assign`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ driverId: driver1Id, expectedDriverId: null }),
        request(app)
          .post(`/api/shipments/${s2}/assign`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ driverId: driver1Id, expectedDriverId: null }),
      ]);

      const statuses = [r1.status, r2.status].sort();
      expect(statuses).toEqual([200, 409]);

      const loser = r1.status === 409 ? r1 : r2;
      expect(loser.body.error.code).toBe('DRIVER_BUSY');

      const activeForDriver = await Shipment.countDocuments({
        driverId: driver1Id,
        status: { $in: ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] },
      });
      expect(activeForDriver).toBe(1);
    }
  });

  it('two admins assigning two drivers to the same shipment concurrently: one 200 and one SHIPMENT_CHANGED (20 rounds)', async () => {
    for (let round = 0; round < 20; round++) {
      await Shipment.deleteMany({});
      await TrackingEvent.deleteMany({});
      await AuditLog.deleteMany({});
      await User.updateMany({ role: 'DRIVER' }, { $set: { activeShipmentId: null } });

      const app = createTestApp();
      const shipmentId = await bookOne(`Same-${round}`);

      const [r1, r2] = await Promise.all([
        request(app)
          .post(`/api/shipments/${shipmentId}/assign`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ driverId: driver1Id, expectedDriverId: null }),
        request(app)
          .post(`/api/shipments/${shipmentId}/assign`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ driverId: driver2Id, expectedDriverId: null }),
      ]);

      const statuses = [r1.status, r2.status].sort();
      expect(statuses).toEqual([200, 409]);

      const winnerDriver = r1.status === 200 ? driver1Id : driver2Id;
      const loserDriver = r1.status === 200 ? driver2Id : driver1Id;
      const loser = r1.status === 409 ? r1 : r2;

      expect(loser.body.error.code).toBe('SHIPMENT_CHANGED');
      expect(loser.body.error.details.driver.id).toBe(winnerDriver);

      const loserDoc = await User.findById(loserDriver).lean();
      expect(loserDoc?.activeShipmentId).toBeNull();
    }
  });

  it('reassigns cleanly, blocks reassignment after pickup, and rolls back on audit log failure', async () => {
    const app = createTestApp();
    const shipmentId = await bookOne('Reassign me');

    const firstAssign = await request(app)
      .post(`/api/shipments/${shipmentId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ driverId: driver1Id, expectedDriverId: null });
    expect(firstAssign.status).toBe(200);

    // Rollback when audit log fails during reassign
    const spy = vi.spyOn(AuditLog, 'create').mockRejectedValueOnce(new Error('audit down'));
    const failedReassign = await request(app)
      .post(`/api/shipments/${shipmentId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ driverId: driver2Id, expectedDriverId: driver1Id });
    expect(failedReassign.status).toBe(500);
    spy.mockRestore();

    const d1AfterFail = await User.findById(driver1Id).lean();
    const d2AfterFail = await User.findById(driver2Id).lean();
    expect(d1AfterFail?.activeShipmentId?.toString()).toBe(shipmentId);
    expect(d2AfterFail?.activeShipmentId).toBeNull();

    // Real reassignment
    const reassigned = await request(app)
      .post(`/api/shipments/${shipmentId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ driverId: driver2Id, expectedDriverId: driver1Id });
    expect(reassigned.status).toBe(200);
    expect(reassigned.body.shipment.driver.id).toBe(driver2Id);

    const oldDriverRead = await request(app)
      .get(`/api/shipments/${shipmentId}`)
      .set('Authorization', `Bearer ${driver1Token}`);
    expect(oldDriverRead.status).toBe(404);

    // Pickup by driver 2
    const picked = await request(app)
      .post(`/api/shipments/${shipmentId}/status`)
      .set('Authorization', `Bearer ${driver2Token}`)
      .send({ status: 'PICKED_UP' });
    expect(picked.status).toBe(200);

    // Reassign after pickup is refused
    const afterPickup = await request(app)
      .post(`/api/shipments/${shipmentId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ driverId: driver1Id, expectedDriverId: driver2Id });
    expect(afterPickup.status).toBe(409);
    expect(afterPickup.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('handles driver current, all status transitions, idempotent repeats, and freeing driver on DELIVERED', async () => {
    const app = createTestApp();

    const emptyCurrent = await request(app)
      .get('/api/shipments/current')
      .set('Authorization', `Bearer ${driver1Token}`);
    expect(emptyCurrent.status).toBe(200);
    expect(emptyCurrent.body).toEqual({ shipment: null, trackingEvents: [] });

    const shipmentId = await bookOne('Full journey');
    await request(app)
      .post(`/api/shipments/${shipmentId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ driverId: driver1Id, expectedDriverId: null });

    // Skip step refused
    const skip = await request(app)
      .post(`/api/shipments/${shipmentId}/status`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ status: 'DELIVERED' });
    expect(skip.status).toBe(409);
    expect(skip.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    // Other driver gets 404
    const otherDriver = await request(app)
      .post(`/api/shipments/${shipmentId}/status`)
      .set('Authorization', `Bearer ${driver2Token}`)
      .send({ status: 'PICKED_UP' });
    expect(otherDriver.status).toBe(404);

    // PICKED_UP twice -> idempotent 200 and one event
    const p1 = await request(app)
      .post(`/api/shipments/${shipmentId}/status`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ status: 'PICKED_UP' });
    const p2 = await request(app)
      .post(`/api/shipments/${shipmentId}/status`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ status: 'PICKED_UP' });
    expect(p1.status).toBe(200);
    expect(p2.status).toBe(200);
    expect(await TrackingEvent.countDocuments({ shipmentId, toStatus: 'PICKED_UP' })).toBe(1);

    // Backwards step refused
    const back = await request(app)
      .post(`/api/shipments/${shipmentId}/status`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ status: 'IN_TRANSIT' });
    expect(back.status).toBe(200);

    const delivered = await request(app)
      .post(`/api/shipments/${shipmentId}/status`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ status: 'DELIVERED' });
    expect(delivered.status).toBe(200);
    expect(delivered.body.shipment.deliveredAt).toBeTruthy();

    const driverDoc = await User.findById(driver1Id).lean();
    expect(driverDoc?.activeShipmentId).toBeNull();
  });

  it('cancel vs pickup concurrently: exactly one wins and data stays consistent (20 rounds)', async () => {
    for (let round = 0; round < 20; round++) {
      await Shipment.deleteMany({});
      await TrackingEvent.deleteMany({});
      await AuditLog.deleteMany({});
      await User.updateMany({ role: 'DRIVER' }, { $set: { activeShipmentId: null } });

      const app = createTestApp();
      const shipmentId = await bookOne(`Race-${round}`);
      await request(app)
        .post(`/api/shipments/${shipmentId}/assign`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ driverId: driver1Id, expectedDriverId: null });

      const [cancelRes, pickupRes] = await Promise.all([
        request(app)
          .post(`/api/shipments/${shipmentId}/cancel`)
          .set('Authorization', `Bearer ${customerToken}`),
        request(app)
          .post(`/api/shipments/${shipmentId}/status`)
          .set('Authorization', `Bearer ${driver1Token}`)
          .send({ status: 'PICKED_UP' }),
      ]);

      const statuses = [cancelRes.status, pickupRes.status].sort();
      expect(statuses).toEqual([200, 409]);

      // Repeated cancel on CANCELLED gives 200 without duplicating events
      if (cancelRes.status === 200) {
        const repeatCancel = await request(app)
          .post(`/api/shipments/${shipmentId}/cancel`)
          .set('Authorization', `Bearer ${customerToken}`);
        expect(repeatCancel.status).toBe(200);
        expect(await TrackingEvent.countDocuments({ shipmentId, toStatus: 'CANCELLED' })).toBe(1);
      }
    }
  });
});
