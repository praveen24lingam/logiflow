import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ensureDatabase } from '../src/db/ensureDatabase.js';
import { Shipment } from '../src/models/Shipment.js';
import { User } from '../src/models/User.js';
import { ensureAdminUser, seedDemoData } from '../src/scripts/seed.js';
import { resetDatabase } from '../src/scripts/seedReset.js';
import { expectConsistent } from './expectConsistent.js';
import { connectTestDatabase, disconnectTestDatabase } from './testDb.js';

describe('seed and seed:reset', () => {
  let dbName = '';

  beforeAll(async () => {
    const info = await connectTestDatabase();
    dbName = info.dbName;
    await ensureDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  it('creates exact status counts, stays consistent, and is idempotent when run twice', async () => {
    await ensureAdminUser({
      name: 'Owner Admin',
      email: 'owner@logiflow.example',
      password: 'owner-password-123',
    });

    const first = await seedDemoData('demo-password-123');
    expect(first.createdDemoShipments).toBe(120);

    expect(await Shipment.countDocuments({ status: 'BOOKED' })).toBe(10);
    expect(await Shipment.countDocuments({ status: 'ASSIGNED' })).toBe(2);
    expect(await Shipment.countDocuments({ status: 'PICKED_UP' })).toBe(1);
    expect(await Shipment.countDocuments({ status: 'IN_TRANSIT' })).toBe(2);
    expect(await Shipment.countDocuments({ status: 'DELIVERED' })).toBe(95);
    expect(await Shipment.countDocuments({ status: 'CANCELLED' })).toBe(10);

    const demoCustomer = await User.findOne({ email: 'customer@logiflow.example' }).lean();
    expect(demoCustomer).toBeTruthy();
    expect(await Shipment.countDocuments({ customerId: demoCustomer?._id })).toBe(14);

    const demoDriver = await User.findOne({ email: 'driver@logiflow.example' }).lean();
    expect(demoDriver?.activeShipmentId).toBeTruthy();

    await expectConsistent();

    const second = await seedDemoData('demo-password-123');
    expect(second.createdDemoShipments).toBe(0);
    expect(await Shipment.countDocuments()).toBe(120);
  });

  it('refuses to reset without the exact matching database name', async () => {
    await expect(resetDatabase(null)).rejects.toThrow(/Refusing to reset/);
    await expect(resetDatabase('wrong_name')).rejects.toThrow(/Refusing to reset/);
    expect(await Shipment.countDocuments()).toBe(120);

    await resetDatabase(dbName);
    expect(await Shipment.countDocuments()).toBe(0);
    expect(await User.countDocuments()).toBe(0);
  });
});
