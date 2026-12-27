import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { calculateExpectedDeliveryAt } from '../src/lib/dates.js';
import { computeActions, toShipmentDetail } from '../src/modules/shipments/shipmentMapper.js';
import { isDelayedShipment } from '../src/modules/shipments/shipmentStatus.js';

describe('shipment rules', () => {
  it('calculates expected delivery at 23:59:59 IST (2 days same PIN region, 5 days otherwise)', () => {
    // 2026-12-21 00:30 IST === 2026-12-20 19:00 UTC
    const bookedAt = new Date('2026-12-20T19:00:00.000Z');

    const sameRegion = calculateExpectedDeliveryAt(bookedAt, '560034', '570001');
    // 2 days after 21 Dec -> 23 Dec 23:59:59 IST === 23 Dec 18:29:59 UTC
    expect(sameRegion.toISOString()).toBe('2026-12-23T18:29:59.000Z');

    const diffRegion = calculateExpectedDeliveryAt(bookedAt, '560034', '411038');
    // 5 days after 21 Dec -> 26 Dec 23:59:59 IST === 26 Dec 18:29:59 UTC
    expect(diffRegion.toISOString()).toBe('2026-12-26T18:29:59.000Z');
  });

  it('computes actions per role and status', () => {
    const customerId = new mongoose.Types.ObjectId();
    const driverId = new mongoose.Types.ObjectId();
    const otherId = new mongoose.Types.ObjectId();

    const customer = { id: customerId.toString(), role: 'CUSTOMER' as const, name: 'Ananya' };
    const driver = { id: driverId.toString(), role: 'DRIVER' as const, name: 'Imran' };
    const admin = { id: otherId.toString(), role: 'ADMIN' as const, name: 'Priya' };

    expect(computeActions({ status: 'BOOKED', customerId, driverId: null }, customer)).toEqual({
      canAssign: false,
      canCancel: true,
      nextStatus: null,
    });
    expect(computeActions({ status: 'BOOKED', customerId, driverId: null }, admin)).toEqual({
      canAssign: true,
      canCancel: false,
      nextStatus: null,
    });
    expect(computeActions({ status: 'ASSIGNED', customerId, driverId }, driver)).toEqual({
      canAssign: false,
      canCancel: false,
      nextStatus: 'PICKED_UP',
    });
    expect(computeActions({ status: 'PICKED_UP', customerId, driverId }, customer)).toEqual({
      canAssign: false,
      canCancel: false,
      nextStatus: null,
    });
    expect(computeActions({ status: 'IN_TRANSIT', customerId, driverId }, driver)).toEqual({
      canAssign: false,
      canCancel: false,
      nextStatus: 'DELIVERED',
    });
    expect(computeActions({ status: 'DELIVERED', customerId, driverId }, driver)).toEqual({
      canAssign: false,
      canCancel: false,
      nextStatus: null,
    });
  });

  it('masks admin actor name as Dispatch for customers and drivers', () => {
    const now = new Date('2026-12-21T05:00:00.000Z');
    const shipmentId = new mongoose.Types.ObjectId();
    const customerId = new mongoose.Types.ObjectId();
    const adminId = new mongoose.Types.ObjectId();

    const address = {
      name: 'Ananya Rao',
      phone: '5555010421',
      addressLine: '14, 5th Cross, Koramangala',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560034',
    };

    const shipment = {
      _id: shipmentId,
      trackingNumber: 'LF4827193605',
      customerId,
      sender: address,
      receiver: { ...address, name: 'Vikram Deshmukh', city: 'Pune', state: 'Maharashtra', pincode: '411038' },
      receiverNameLower: 'vikram deshmukh',
      parcel: { description: 'Cotton sarees', weightGrams: 2400 },
      status: 'ASSIGNED' as const,
      driverId: new mongoose.Types.ObjectId(),
      expectedDeliveryAt: new Date('2026-12-26T18:29:59.000Z'),
      deliveredAt: null,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    };

    const event = {
      _id: new mongoose.Types.ObjectId(),
      shipmentId,
      fromStatus: 'BOOKED' as const,
      toStatus: 'ASSIGNED' as const,
      driverName: 'Imran Shaikh',
      actor: { userId: adminId, role: 'ADMIN' as const, name: 'Priya Nair' },
      createdAt: now,
    };

    const forCustomer = toShipmentDetail(
      shipment,
      [event],
      { id: customerId.toString(), name: 'Ananya Rao' },
      null,
      { id: customerId.toString(), role: 'CUSTOMER', name: 'Ananya Rao' },
      now,
    );
    expect(forCustomer.trackingEvents[0]?.actor.name).toBe('Dispatch');

    const forAdmin = toShipmentDetail(
      shipment,
      [event],
      { id: customerId.toString(), name: 'Ananya Rao' },
      null,
      { id: adminId.toString(), role: 'ADMIN', name: 'Priya Nair' },
      now,
    );
    expect(forAdmin.trackingEvents[0]?.actor.name).toBe('Priya Nair');
  });

  it('calculates isDelayed only for non-final shipments past expectedDeliveryAt', () => {
    const past = new Date('2026-12-01T00:00:00.000Z');
    const future = new Date('2026-12-30T00:00:00.000Z');
    const now = new Date('2026-12-15T00:00:00.000Z');

    expect(isDelayedShipment({ status: 'BOOKED', expectedDeliveryAt: past }, now)).toBe(true);
    expect(isDelayedShipment({ status: 'BOOKED', expectedDeliveryAt: future }, now)).toBe(false);
    expect(isDelayedShipment({ status: 'DELIVERED', expectedDeliveryAt: past }, now)).toBe(false);
    expect(isDelayedShipment({ status: 'CANCELLED', expectedDeliveryAt: past }, now)).toBe(false);
  });
});
