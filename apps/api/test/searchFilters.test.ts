import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ensureDatabase } from '../src/db/ensureDatabase.js';
import { Shipment } from '../src/models/Shipment.js';
import { User } from '../src/models/User.js';
import { buildShipmentListFilter } from '../src/modules/shipments/shipments.service.js';
import { createTestApp, TEST_JWT_SECRET } from './createTestApp.js';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

function makeToken(userId: string, role: 'CUSTOMER' | 'ADMIN' | 'DRIVER', name: string): string {
  return jwt.sign({ sub: userId, role, name }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: 900,
  });
}

function hasIndexScan(plan: unknown): boolean {
  if (!plan || typeof plan !== 'object') return false;
  const record = plan as Record<string, unknown>;
  if (record.stage === 'IXSCAN') return true;
  if (hasIndexScan(record.inputStage)) return true;
  if (Array.isArray(record.inputStages) && record.inputStages.some(hasIndexScan)) return true;
  return false;
}

describe('search, filters, and index explain()', () => {
  let customerAId = '';
  let customerAToken = '';
  let customerBId = '';
  let adminId = '';
  let adminToken = '';
  let driverId = '';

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

    const cA = await User.create({
      name: 'Ananya Rao',
      email: 'a@logiflow.example',
      phone: '5555010001',
      passwordHash: 'hash',
      role: 'CUSTOMER',
      isDemo: false,
    });
    const cB = await User.create({
      name: 'Farhan Ali',
      email: 'b@logiflow.example',
      phone: '5555010002',
      passwordHash: 'hash',
      role: 'CUSTOMER',
      isDemo: false,
    });
    const admin = await User.create({
      name: 'Priya Nair',
      email: 'admin@logiflow.example',
      phone: '5555000001',
      passwordHash: 'hash',
      role: 'ADMIN',
      isDemo: false,
    });
    const driver = await User.create({
      name: 'Imran Shaikh',
      email: 'driver@logiflow.example',
      phone: '5555020001',
      passwordHash: 'hash',
      role: 'DRIVER',
      vehicleType: 'BIKE',
      vehicleNumber: 'KA 05 ZZ 0001',
      activeShipmentId: null,
      isDemo: false,
    });

    customerAId = cA._id.toString();
    customerAToken = makeToken(customerAId, 'CUSTOMER', cA.name);
    customerBId = cB._id.toString();
    adminId = admin._id.toString();
    adminToken = makeToken(adminId, 'ADMIN', admin.name);
    driverId = driver._id.toString();

    const baseAddr = {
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
        trackingNumber: 'LF4827193605',
        customerId: cA._id,
        sender: baseAddr,
        receiver: { ...baseAddr, name: 'Vikram Deshmukh', city: 'Pune', pincode: '411038' },
        receiverNameLower: 'vikram deshmukh',
        parcel: { description: 'Sarees', weightGrams: 1200 },
        status: 'IN_TRANSIT',
        driverId: driver._id,
        expectedDeliveryAt: new Date('2020-01-01T18:29:59.000Z'), // delayed
        deliveredAt: null,
        isDemo: false,
        // 2026-12-21 00:30 IST === 2026-12-20 19:00 UTC
        createdAt: new Date('2026-12-20T19:00:00.000Z'),
        updatedAt: new Date('2026-12-20T19:00:00.000Z'),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        trackingNumber: 'LF7710352864',
        customerId: cB._id,
        sender: baseAddr,
        receiver: { ...baseAddr, name: 'Meera Iyer', city: 'Chennai', pincode: '600001' },
        receiverNameLower: 'meera iyer',
        parcel: { description: 'Books', weightGrams: 900 },
        status: 'BOOKED',
        driverId: null,
        expectedDeliveryAt: new Date('2099-01-01T18:29:59.000Z'),
        deliveredAt: null,
        isDemo: false,
        createdAt: new Date('2026-12-15T10:00:00.000Z'),
        updatedAt: new Date('2026-12-15T10:00:00.000Z'),
      },
    ]);
  });

  it('matches tracking numbers with spaces, lowercase, or digits only', async () => {
    const app = createTestApp();

    for (const q of ['LF 4827', 'lf4827', '4827']) {
      const res = await request(app)
        .get(`/api/shipments?q=${encodeURIComponent(q)}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
      expect(res.body.items[0].trackingNumber).toBe('LF4827193605');
    }
  });

  it('matches receiver name case-insensitively and safely handles regex characters', async () => {
    const app = createTestApp();

    const byName = await request(app)
      .get('/api/shipments?q=vIkRaM')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byName.status).toBe(200);
    expect(byName.body.total).toBe(1);

    const special = await request(app)
      .get(`/api/shipments?q=${encodeURIComponent('.*(')}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(special.status).toBe(200);
    expect(special.body.total).toBe(0);
  });

  it('filters by IST day, delayed, status, driverId, and enforces scope', async () => {
    const app = createTestApp();

    // 2026-12-20T19:00Z is 2026-12-21 00:30 IST
    const istDay = await request(app)
      .get('/api/shipments?from=2026-12-21&to=2026-12-21')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(istDay.status).toBe(200);
    expect(istDay.body.total).toBe(1);
    expect(istDay.body.items[0].trackingNumber).toBe('LF4827193605');

    const combined = await request(app)
      .get(`/api/shipments?status=IN_TRANSIT&driverId=${driverId}&delayed=true`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(combined.status).toBe(200);
    expect(combined.body.total).toBe(1);

    // Customer cannot pass driverId
    const custDriverFilter = await request(app)
      .get(`/api/shipments?driverId=${driverId}`)
      .set('Authorization', `Bearer ${customerAToken}`);
    expect(custDriverFilter.status).toBe(400);
    expect(custDriverFilter.body.error.code).toBe('VALIDATION_ERROR');

    // Customer filter never leaks another customer's shipment
    const scopedSearch = await request(app)
      .get('/api/shipments?q=LF7710')
      .set('Authorization', `Bearer ${customerAToken}`);
    expect(scopedSearch.status).toBe(200);
    expect(scopedSearch.body.total).toBe(0);
    expect(customerBId).toBeTruthy();
  });

  it('explain() uses an index for customer list, admin status list, and tracking search', async () => {
    const customerFilter = buildShipmentListFilter(
      { page: 1, limit: 25 },
      { id: customerAId, role: 'CUSTOMER', name: 'Ananya Rao' },
    );
    const adminStatusFilter = buildShipmentListFilter(
      { status: 'BOOKED', page: 1, limit: 25 },
      { id: adminId, role: 'ADMIN', name: 'Priya Nair' },
    );
    const trackingFilter = buildShipmentListFilter(
      { q: 'LF4827', page: 1, limit: 25 },
      { id: adminId, role: 'ADMIN', name: 'Priya Nair' },
    );

    const [custExplain, statusExplain, trackingExplain] = await Promise.all([
      Shipment.find(customerFilter).sort({ createdAt: -1, _id: -1 }).explain('queryPlanner'),
      Shipment.find(adminStatusFilter).sort({ createdAt: -1, _id: -1 }).explain('queryPlanner'),
      Shipment.find(trackingFilter).explain('queryPlanner'),
    ]);

    expect(hasIndexScan((custExplain as { queryPlanner?: { winningPlan?: unknown } }).queryPlanner?.winningPlan)).toBe(true);
    expect(hasIndexScan((statusExplain as { queryPlanner?: { winningPlan?: unknown } }).queryPlanner?.winningPlan)).toBe(true);
    expect(hasIndexScan((trackingExplain as { queryPlanner?: { winningPlan?: unknown } }).queryPlanner?.winningPlan)).toBe(true);
  });
});
