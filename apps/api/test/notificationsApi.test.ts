import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ensureDatabase } from '../src/db/ensureDatabase.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Notification } from '../src/models/Notification.js';
import { User } from '../src/models/User.js';
import { createTestApp, TEST_JWT_SECRET } from './createTestApp.js';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

function makeToken(userId: string, role: 'ADMIN' | 'CUSTOMER', name: string): string {
  return jwt.sign({ sub: userId, role, name }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: 900,
  });
}

describe('notifications API', () => {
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
    await Notification.deleteMany({});
    await AuditLog.deleteMany({});

    const admin = await User.create({
      name: 'Priya Nair',
      email: 'priya@logiflow.example',
      phone: '5555000001',
      passwordHash: 'hash',
      role: 'ADMIN',
      isDemo: false,
    });
    adminToken = makeToken(admin._id.toString(), 'ADMIN', admin.name);
  });

  it('lists notifications by status and handles concurrent retry atomically with one audit log', async () => {
    const failed = await Notification.create({
      shipmentId: new mongoose.Types.ObjectId(),
      trackingNumber: 'LF4827193605',
      type: 'SHIPMENT_PICKED_UP',
      toEmail: 'customer@logiflow.example',
      subject: 'LF 4827 1936 05 was picked up',
      body: 'Hello Ananya',
      status: 'FAILED',
      attempts: 5,
      maxAttempts: 5,
      lastError: 'Demo: the email provider did not answer',
      isDemo: true,
    });

    const app = createTestApp();

    const listFailed = await request(app)
      .get('/api/notifications?status=FAILED')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listFailed.status).toBe(200);
    expect(listFailed.body.total).toBe(1);
    expect(listFailed.body.items[0].id).toBe(failed._id.toString());

    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/notifications/${failed._id.toString()}/retry`)
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .post(`/api/notifications/${failed._id.toString()}/retry`)
        .set('Authorization', `Bearer ${adminToken}`),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([202, 409]);

    const loser = r1.status === 409 ? r1 : r2;
    expect(loser.body.error.code).toBe('NOTIFICATION_NOT_FAILED');

    const reloaded = await Notification.findById(failed._id).lean();
    expect(reloaded?.status).toBe('PENDING');
    expect(reloaded?.attempts).toBe(0);
    expect(await AuditLog.countDocuments({ action: 'NOTIFICATION_RETRIED' })).toBe(1);
  });
});
