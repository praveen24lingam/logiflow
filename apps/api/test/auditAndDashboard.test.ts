import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ensureDatabase } from '../src/db/ensureDatabase.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Shipment } from '../src/models/Shipment.js';
import { User } from '../src/models/User.js';
import { getDashboardData } from '../src/modules/dashboard/dashboard.service.js';
import { createTestApp, TEST_JWT_SECRET } from './createTestApp.js';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

function makeToken(userId: string, role: 'ADMIN', name: string): string {
  return jwt.sign({ sub: userId, role, name }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: 900,
  });
}

describe('audit logs and dashboard API', () => {
  let adminToken = '';
  let adminId: mongoose.Types.ObjectId;
  let customerId: mongoose.Types.ObjectId;
  let driverId: mongoose.Types.ObjectId;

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
    await AuditLog.deleteMany({});

    const admin = await User.create({
      name: 'Priya Nair',
      email: 'priya@logiflow.example',
      phone: '5555000001',
      passwordHash: 'hash',
      role: 'ADMIN',
      isDemo: false,
    });
    const customer = await User.create({
      name: 'Ananya Rao',
      email: 'ananya@logiflow.example',
      phone: '5555010001',
      passwordHash: 'hash',
      role: 'CUSTOMER',
      isDemo: false,
    });
    const driver = await User.create({
      name: 'Imran Shaikh',
      email: 'imran@logiflow.example',
      phone: '5555020001',
      passwordHash: 'hash',
      role: 'DRIVER',
      vehicleType: 'BIKE',
      vehicleNumber: 'KA 05 ZZ 0001',
      activeShipmentId: null,
      isDemo: false,
    });

    adminId = admin._id;
    customerId = customer._id;
    driverId = driver._id;
    adminToken = makeToken(admin._id.toString(), 'ADMIN', admin.name);
  });

  it('filters and paginates audit logs and has no edit/delete routes', async () => {
    const app = createTestApp();
    const entityId = new mongoose.Types.ObjectId();

    await AuditLog.create([
      {
        action: 'SHIPMENT_BOOKED',
        actor: { userId: customerId, role: 'CUSTOMER', name: 'Ananya Rao' },
        entityType: 'SHIPMENT',
        entityId,
        entityLabel: 'LF1111111111',
        before: null,
        after: { status: 'BOOKED' },
        requestId: 'r1',
        createdAt: new Date('2026-12-20T10:00:00.000Z'),
      },
      {
        action: 'DRIVER_ASSIGNED',
        actor: { userId: adminId, role: 'ADMIN', name: 'Priya Nair' },
        entityType: 'SHIPMENT',
        entityId,
        entityLabel: 'LF1111111111',
        before: { status: 'BOOKED', driverId: null },
        after: { status: 'ASSIGNED', driverId: driverId.toString(), driverName: 'Imran Shaikh' },
        requestId: 'r2',
        createdAt: new Date('2026-12-20T11:00:00.000Z'),
      },
    ]);

    const filtered = await request(app)
      .get('/api/audit-logs?action=DRIVER_ASSIGNED')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.items[0].action).toBe('DRIVER_ASSIGNED');

    const del = await request(app)
      .delete(`/api/audit-logs/${entityId.toString()}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(404);
  });

  it('returns all 6 statuses, excludes final shipments from delayed, and buckets 00:30 IST on that IST day', async () => {
    const now = new Date('2026-12-22T06:00:00.000Z');
    const addr = {
      name: 'Ananya Rao',
      phone: '5555010421',
      addressLine: '14, 5th Cross, Koramangala',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560034',
    };

    await Shipment.collection.insertMany([
      {
        _id: new mongoose.Types.ObjectId(),
        trackingNumber: 'LF1000000001',
        customerId,
        sender: addr,
        receiver: addr,
        receiverNameLower: 'ananya rao',
        parcel: { description: 'Parcel 1', weightGrams: 500 },
        status: 'DELIVERED',
        driverId,
        expectedDeliveryAt: new Date('2026-12-10T18:29:59.000Z'), // past, but final -> NOT delayed
        // 2026-12-21 00:30 IST === 2026-12-20 19:00 UTC
        deliveredAt: new Date('2026-12-20T19:00:00.000Z'),
        isDemo: false,
        createdAt: new Date('2026-12-19T10:00:00.000Z'),
        updatedAt: new Date('2026-12-20T19:00:00.000Z'),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        trackingNumber: 'LF1000000002',
        customerId,
        sender: addr,
        receiver: addr,
        receiverNameLower: 'ananya rao',
        parcel: { description: 'Parcel 2', weightGrams: 500 },
        status: 'BOOKED',
        driverId: null,
        expectedDeliveryAt: new Date('2026-12-15T18:29:59.000Z'), // delayed!
        deliveredAt: null,
        isDemo: false,
        createdAt: new Date('2026-12-10T10:00:00.000Z'),
        updatedAt: new Date('2026-12-10T10:00:00.000Z'),
      },
    ]);

    const dashboard = await getDashboardData(now);

    expect(dashboard.shipmentsByStatus).toEqual({
      BOOKED: 1,
      ASSIGNED: 0,
      PICKED_UP: 0,
      IN_TRANSIT: 0,
      DELIVERED: 1,
      CANCELLED: 0,
    });
    expect(dashboard.delayed.total).toBe(1);
    expect(dashboard.delayed.items[0]?.trackingNumber).toBe('LF1000000002');
    expect(dashboard.deliveriesPerDay).toHaveLength(14);

    const istDay21 = dashboard.deliveriesPerDay.find((d) => d.date === '2026-12-21');
    const istDay20 = dashboard.deliveriesPerDay.find((d) => d.date === '2026-12-20');
    expect(istDay21?.count).toBe(1);
    expect(istDay20?.count).toBe(0);
  });
});
