import type { SignedInUser } from '../../middleware/requireAuth.js';
import type { ShipmentDoc, ShipmentStatus } from '../../models/Shipment.js';
import type { TrackingEventDoc } from '../../models/TrackingEvent.js';
import type { UserRole } from '../../models/User.js';
import { ASSIGNABLE, CANCELLABLE, isDelayedShipment, NEXT_STATUS } from './shipmentStatus.js';

export interface CustomerSummary {
  id: string;
  name: string;
}

export interface DriverSummary {
  id: string;
  name: string;
  vehicleNumber: string;
}

export interface ShipmentActions {
  canAssign: boolean;
  canCancel: boolean;
  nextStatus: 'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERED' | null;
}

export interface ShipmentDetailDto {
  shipment: {
    id: string;
    trackingNumber: string;
    status: ShipmentStatus;
    sender: ShipmentDoc['sender'];
    receiver: ShipmentDoc['receiver'];
    parcel: ShipmentDoc['parcel'];
    customer: CustomerSummary;
    driver: DriverSummary | null;
    expectedDeliveryAt: string;
    isDelayed: boolean;
    deliveredAt: string | null;
    isDemo: boolean;
    createdAt: string;
    updatedAt: string;
    actions: ShipmentActions;
  };
  trackingEvents: Array<{
    id: string;
    fromStatus: ShipmentStatus | null;
    toStatus: ShipmentStatus;
    driverName: string | null;
    actor: { name: string; role: UserRole };
    createdAt: string;
  }>;
}

export interface ShipmentListItemDto {
  id: string;
  trackingNumber: string;
  status: ShipmentStatus;
  senderCity: string;
  receiverName: string;
  receiverCity: string;
  customer: CustomerSummary;
  driver: DriverSummary | null;
  expectedDeliveryAt: string;
  isDelayed: boolean;
  deliveredAt: string | null;
  isDemo: boolean;
  createdAt: string;
}

export function computeActions(
  shipment: Pick<ShipmentDoc, 'status' | 'customerId' | 'driverId'>,
  user: SignedInUser,
): ShipmentActions {
  const canAssign = user.role === 'ADMIN' && ASSIGNABLE.includes(shipment.status);
  const canCancel =
    user.role === 'CUSTOMER' &&
    shipment.customerId.toString() === user.id &&
    CANCELLABLE.includes(shipment.status);

  let nextStatus: ShipmentActions['nextStatus'] = null;
  if (
    user.role === 'DRIVER' &&
    shipment.driverId &&
    shipment.driverId.toString() === user.id
  ) {
    const candidate = NEXT_STATUS[shipment.status];
    if (
      candidate === 'PICKED_UP' ||
      candidate === 'IN_TRANSIT' ||
      candidate === 'DELIVERED'
    ) {
      nextStatus = candidate;
    }
  }

  return { canAssign, canCancel, nextStatus };
}

function visibleActorName(actor: { name: string; role: UserRole }, viewer: SignedInUser): string {
  if (viewer.role !== 'ADMIN' && actor.role === 'ADMIN') {
    return 'Dispatch';
  }
  return actor.name;
}

export function toShipmentDetail(
  shipment: ShipmentDoc,
  events: TrackingEventDoc[],
  customer: CustomerSummary,
  driver: DriverSummary | null,
  viewer: SignedInUser,
  now: Date = new Date(),
): ShipmentDetailDto {
  return {
    shipment: {
      id: shipment._id.toString(),
      trackingNumber: shipment.trackingNumber,
      status: shipment.status,
      sender: {
        name: shipment.sender.name,
        phone: shipment.sender.phone,
        addressLine: shipment.sender.addressLine,
        city: shipment.sender.city,
        state: shipment.sender.state,
        pincode: shipment.sender.pincode,
      },
      receiver: {
        name: shipment.receiver.name,
        phone: shipment.receiver.phone,
        addressLine: shipment.receiver.addressLine,
        city: shipment.receiver.city,
        state: shipment.receiver.state,
        pincode: shipment.receiver.pincode,
      },
      parcel: {
        description: shipment.parcel.description,
        weightGrams: shipment.parcel.weightGrams,
      },
      customer,
      driver,
      expectedDeliveryAt: shipment.expectedDeliveryAt.toISOString(),
      isDelayed: isDelayedShipment(shipment, now),
      deliveredAt: shipment.deliveredAt ? shipment.deliveredAt.toISOString() : null,
      isDemo: shipment.isDemo,
      createdAt: shipment.createdAt.toISOString(),
      updatedAt: shipment.updatedAt.toISOString(),
      actions: computeActions(shipment, viewer),
    },
    trackingEvents: events.map((event) => ({
      id: event._id.toString(),
      fromStatus: event.fromStatus ?? null,
      toStatus: event.toStatus,
      driverName: event.driverName ?? null,
      actor: {
        name: visibleActorName(event.actor, viewer),
        role: event.actor.role,
      },
      createdAt: event.createdAt.toISOString(),
    })),
  };
}

export function toShipmentListItem(
  shipment: ShipmentDoc,
  customer: CustomerSummary,
  driver: DriverSummary | null,
  now: Date = new Date(),
): ShipmentListItemDto {
  return {
    id: shipment._id.toString(),
    trackingNumber: shipment.trackingNumber,
    status: shipment.status,
    senderCity: shipment.sender.city,
    receiverName: shipment.receiver.name,
    receiverCity: shipment.receiver.city,
    customer,
    driver,
    expectedDeliveryAt: shipment.expectedDeliveryAt.toISOString(),
    isDelayed: isDelayedShipment(shipment, now),
    deliveredAt: shipment.deliveredAt ? shipment.deliveredAt.toISOString() : null,
    isDemo: shipment.isDemo,
    createdAt: shipment.createdAt.toISOString(),
  };
}
