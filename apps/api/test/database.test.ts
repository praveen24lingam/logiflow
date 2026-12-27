import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ensureDatabase } from '../src/db/ensureDatabase.js';
import { withTransaction } from '../src/db/withTransaction.js';
import { User } from '../src/models/User.js';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

function baseShipmentDoc(overrides: Record<string, unknown> = {}) {
  const customerId = new mongoose.Types.ObjectId();
  const address = {
    name: 'Ananya Rao',
    phone: '5555010421',
    addressLine: '14, 5th Cross, Koramangala 4th Block',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560034',
  };
  return {
    trackingNumber: `LF${String(Math.floor(1_000_000_000 + Math.random() * 8_999_999_999))}`,
    customerId,
    sender: address,
    receiver: { ...address, name: 'Vikram Deshmukh', city: 'Pune', state: 'Maharashtra', pincode: '411038' },
    receiverNameLower: 'vikram deshmukh',
    parcel: { description: 'Cotton sarees', weightGrams: 2400 },
    status: 'BOOKED',
    driverId: null,
    expectedDeliveryAt: new Date('2026-12-26T18:29:59.000Z'),
    deliveredAt: null,
    isDemo: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('database foundation', () => {
  beforeAll(async () => {
    await connectTestDatabase();
    await ensureDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  beforeEach(async () => {
    const db = mongoose.connection.db;
    if (!db) throw new Error('Database not connected');
    await db.collection('users').deleteMany({});
    await db.collection('shipments').deleteMany({});
  });

  it('ensureDatabase is idempotent and does not create notifications in Version 1', async () => {
    const db = mongoose.connection.db;
    if (!db) throw new Error('Database not connected');

    await ensureDatabase();
    const collections = await db.listCollections({}, { nameOnly: true }).toArray();
    const names = collections.map((c) => c.name);

    expect(names).toEqual(
      expect.arrayContaining([
        'users',
        'shipments',
        'trackingEvents',
        'auditLogs',
        'idempotencyKeys',
        'refreshTokens',
      ]),
    );
    expect(names).not.toContain('notifications');
  });

  it('creates all required indexes with exact options', async () => {
    const db = mongoose.connection.db;
    if (!db) throw new Error('Database not connected');

    const userIndexes = await db.collection('users').indexes();
    expect(userIndexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { email: 1 }, unique: true }),
        expect.objectContaining({
          key: { activeShipmentId: 1 },
          unique: true,
          partialFilterExpression: { activeShipmentId: { $type: 'objectId' } },
        }),
        expect.objectContaining({ key: { role: 1, activeShipmentId: 1, name: 1 } }),
      ]),
    );

    const shipmentIndexes = await db.collection('shipments').indexes();
    expect(shipmentIndexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { trackingNumber: 1 }, unique: true }),
        expect.objectContaining({
          name: 'one_active_shipment_per_driver',
          key: { driverId: 1 },
          unique: true,
          partialFilterExpression: { status: { $in: ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] } },
        }),
        expect.objectContaining({ key: { customerId: 1, createdAt: -1, _id: -1 } }),
        expect.objectContaining({ key: { driverId: 1, createdAt: -1, _id: -1 } }),
        expect.objectContaining({ key: { status: 1, createdAt: -1, _id: -1 } }),
        expect.objectContaining({ key: { createdAt: -1, _id: -1 } }),
        expect.objectContaining({ key: { receiverNameLower: 1 } }),
        expect.objectContaining({ key: { status: 1, expectedDeliveryAt: 1 } }),
        expect.objectContaining({
          key: { deliveredAt: 1 },
          partialFilterExpression: { deliveredAt: { $type: 'date' } },
        }),
      ]),
    );

    const idempotencyIndexes = await db.collection('idempotencyKeys').indexes();
    expect(idempotencyIndexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { userId: 1, key: 1 }, unique: true }),
        expect.objectContaining({ key: { createdAt: 1 }, expireAfterSeconds: 86400 }),
      ]),
    );

    const refreshIndexes = await db.collection('refreshTokens').indexes();
    expect(refreshIndexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { tokenHash: 1 }, unique: true }),
        expect.objectContaining({ key: { familyId: 1 } }),
        expect.objectContaining({ key: { expiresAt: 1 }, expireAfterSeconds: 0 }),
      ]),
    );
  });

  it('raw driver refuses invalid shipment and user documents via $jsonSchema', async () => {
    const db = mongoose.connection.db;
    if (!db) throw new Error('Database not connected');

    await expect(
      db.collection('shipments').insertOne(baseShipmentDoc({ status: 'ASSIGNED', driverId: null })),
    ).rejects.toThrow();

    await expect(
      db.collection('shipments').insertOne(
        baseShipmentDoc({
          status: 'BOOKED',
          driverId: new mongoose.Types.ObjectId(),
        }),
      ),
    ).rejects.toThrow();

    await expect(
      db.collection('users').insertOne({
        name: 'Bad Customer',
        email: 'bad@logiflow.example',
        phone: '5555011111',
        passwordHash: 'hash',
        role: 'CUSTOMER',
        activeShipmentId: null,
        isDemo: false,
      }),
    ).rejects.toThrow();
  });

  it('database itself refuses two active shipments for the same driver', async () => {
    const db = mongoose.connection.db;
    if (!db) throw new Error('Database not connected');

    const driverId = new mongoose.Types.ObjectId();
    await db.collection('shipments').insertOne(
      baseShipmentDoc({ status: 'ASSIGNED', driverId }),
    );

    await expect(
      db.collection('shipments').insertOne(
        baseShipmentDoc({ status: 'IN_TRANSIT', driverId }),
      ),
    ).rejects.toThrow(/one_active_shipment_per_driver|E11000/);
  });

  it('withTransaction rolls back all writes when an error is thrown', async () => {
    await expect(
      withTransaction(async (session) => {
        await User.create(
          [
            {
              name: 'First Person',
              email: 'first@logiflow.example',
              phone: '5555010001',
              passwordHash: 'hash',
              role: 'CUSTOMER',
              isDemo: false,
            },
          ],
          { session },
        );
        await User.create(
          [
            {
              name: 'Second Person',
              email: 'second@logiflow.example',
              phone: '5555010002',
              passwordHash: 'hash',
              role: 'CUSTOMER',
              isDemo: false,
            },
          ],
          { session },
        );
        throw new Error('rollback both writes');
      }),
    ).rejects.toThrow('rollback both writes');

    const count = await User.countDocuments();
    expect(count).toBe(0);
  });
});
