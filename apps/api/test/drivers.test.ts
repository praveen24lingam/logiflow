import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ensureDatabase } from '../src/db/ensureDatabase.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Shipment } from '../src/models/Shipment.js';
import { User } from '../src/models/User.js';
import { ensureAdminUser } from '../src/scripts/seed.js';
import { createTestApp, TEST_JWT_SECRET } from './createTestApp.js';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

function makeToken(userId: string, role: 'ADMIN' | 'DRIVER' | 'CUSTOMER', name: string): string {
  return jwt.sign({ sub: userId, role, name }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: 900,
  });
}

describe('admin seed and drivers API', () => {
  let adminToken = '';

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

    await ensureAdminUser({
      name: 'Priya Nair',
      email: 'priya@logiflow.example',
      password: 'admin-password-123',
    });
    const admin = await User.findOne({ email: 'priya@logiflow.example' }).lean();
    if (!admin) throw new Error('Admin not created');
    adminToken = makeToken(admin._id.toString(), 'ADMIN', admin.name);
  });

  it('seed creates admin only once when run twice', async () => {
    const secondRun = await ensureAdminUser({
      name: 'Priya Nair',
      email: 'priya@logiflow.example',
      password: 'admin-password-123',
    });
    expect(secondRun).toBe(false);
    expect(await User.countDocuments({ role: 'ADMIN' })).toBe(1);
  });

  it('creates driver, allows login, rejects duplicate email, hides passwordHash, and lists free drivers first', async () => {
    const app = createTestApp();

    const created = await request(app)
      .post('/api/drivers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Imran Shaikh',
        email: 'imran@logiflow.example',
        phone: '5555020007',
        password: 'driver-password-123',
        vehicleType: 'BIKE',
        vehicleNumber: 'ka 05 zz 0412',
      });

    expect(created.status).toBe(201);
    expect(created.body.driver.vehicleNumber).toBe('KA 05 ZZ 0412');
    expect(created.body.driver.activeShipment).toBeNull();
    expect(created.body.driver.passwordHash).toBeUndefined();

    const audit = await AuditLog.findOne({ action: 'DRIVER_CREATED' }).lean();
    expect(audit).toBeTruthy();
    expect(JSON.stringify(audit)).not.toContain('passwordHash');
    expect(JSON.stringify(audit)).not.toContain('driver-password-123');

    const dup = await request(app)
      .post('/api/drivers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Imran Two',
        email: 'imran@logiflow.example',
        phone: '5555020008',
        password: 'driver-password-123',
        vehicleType: 'VAN',
        vehicleNumber: 'KA 05 ZZ 0413',
      });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_TAKEN');

    // New driver can log in
    const login = await request(app).post('/api/auth/login').send({
      email: 'imran@logiflow.example',
      password: 'driver-password-123',
    });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe('DRIVER');

    // Add a second driver and mark the first busy to verify ordering and available=true
    const created2 = await request(app)
      .post('/api/drivers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Zoya Khan',
        email: 'zoya@logiflow.example',
        phone: '5555020009',
        password: 'driver-password-123',
        vehicleType: 'VAN',
        vehicleNumber: 'KA 05 ZZ 0414',
      });
    expect(created2.status).toBe(201);

    const customer = await User.create({
      name: 'Customer',
      email: 'cust@logiflow.example',
      phone: '5555010001',
      passwordHash: 'hash',
      role: 'CUSTOMER',
      isDemo: false,
    });
    const addr = {
      name: 'Ananya Rao',
      phone: '5555010001',
      addressLine: '14, 5th Cross, Koramangala',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560034',
    };
    const shipment = await Shipment.create({
      trackingNumber: 'LF9999999991',
      customerId: customer._id,
      sender: addr,
      receiver: addr,
      receiverNameLower: 'ananya rao',
      parcel: { description: 'Box', weightGrams: 1000 },
      status: 'ASSIGNED',
      driverId: created.body.driver.id,
      expectedDeliveryAt: new Date('2026-12-30T18:29:59.000Z'),
      deliveredAt: null,
      isDemo: false,
    });
    await User.updateOne({ _id: created.body.driver.id }, { $set: { activeShipmentId: shipment._id } });

    const all = await request(app)
      .get('/api/drivers')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(all.status).toBe(200);
    expect(all.body.items[0].name).toBe('Zoya Khan');
    expect(all.body.items[1].name).toBe('Imran Shaikh');
    expect(all.body.items[1].activeShipment.trackingNumber).toBe('LF9999999991');

    const available = await request(app)
      .get('/api/drivers?available=true')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(available.status).toBe(200);
    expect(available.body.items).toHaveLength(1);
    expect(available.body.items[0].name).toBe('Zoya Khan');
  });
});
