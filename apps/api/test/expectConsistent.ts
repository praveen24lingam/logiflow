import { expect } from 'vitest';
import { Shipment, type ShipmentDoc } from '../src/models/Shipment.js';
import { TrackingEvent } from '../src/models/TrackingEvent.js';
import { User, type UserDoc } from '../src/models/User.js';
import { ACTIVE_STATUSES } from '../src/modules/shipments/shipmentStatus.js';

export async function expectConsistent(): Promise<void> {
  const [shipments, drivers] = await Promise.all([
    Shipment.find({}).lean<ShipmentDoc[]>(),
    User.find({ role: 'DRIVER' }).lean<UserDoc[]>(),
  ]);

  const driverMap = new Map(drivers.map((d) => [d._id.toString(), d]));
  const shipmentMap = new Map(shipments.map((s) => [s._id.toString(), s]));

  // 1. Every active shipment has a driver whose activeShipmentId points back to it.
  for (const shipment of shipments) {
    if (ACTIVE_STATUSES.includes(shipment.status)) {
      expect(shipment.driverId, `active shipment ${shipment.trackingNumber} has driverId`).toBeTruthy();
      const driver = driverMap.get(shipment.driverId!.toString());
      expect(driver, `driver exists for ${shipment.trackingNumber}`).toBeTruthy();
      expect(driver?.activeShipmentId?.toString()).toBe(shipment._id.toString());
    }

    // 3. The latest tracking event matches the shipment status.
    const latestEvent = await TrackingEvent.findOne({ shipmentId: shipment._id })
      .sort({ createdAt: -1, _id: -1 })
      .lean();
    expect(latestEvent, `latest event exists for ${shipment.trackingNumber}`).toBeTruthy();
    expect(latestEvent?.toStatus).toBe(shipment.status);
  }

  // 2. Every driver's activeShipmentId points to an active shipment assigned to that driver.
  for (const driver of drivers) {
    if (driver.activeShipmentId) {
      const shipment = shipmentMap.get(driver.activeShipmentId.toString());
      expect(shipment, `active shipment exists for driver ${driver.name}`).toBeTruthy();
      expect(ACTIVE_STATUSES).toContain(shipment?.status);
      expect(shipment?.driverId?.toString()).toBe(driver._id.toString());
    }
  }
}
