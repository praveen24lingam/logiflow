import type { ShipmentStatus } from '../../models/Shipment.js';

export const NEXT_STATUS: Record<ShipmentStatus, ShipmentStatus | null> = {
  BOOKED: 'ASSIGNED',
  ASSIGNED: 'PICKED_UP',
  PICKED_UP: 'IN_TRANSIT',
  IN_TRANSIT: 'DELIVERED',
  DELIVERED: null,
  CANCELLED: null,
};

export const CANCELLABLE: readonly ShipmentStatus[] = ['BOOKED', 'ASSIGNED'];
export const ASSIGNABLE: readonly ShipmentStatus[] = ['BOOKED', 'ASSIGNED'];
export const FINAL_STATUSES: readonly ShipmentStatus[] = ['DELIVERED', 'CANCELLED'];
export const ACTIVE_STATUSES: readonly ShipmentStatus[] = ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'];

export function isDelayedShipment(
  shipment: { status: ShipmentStatus; expectedDeliveryAt: Date },
  now: Date = new Date(),
): boolean {
  if (FINAL_STATUSES.includes(shipment.status)) {
    return false;
  }
  return shipment.expectedDeliveryAt.getTime() < now.getTime();
}
