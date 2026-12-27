import type { NotificationType } from '../models/Notification.js';
import type { ShipmentStatus } from '../models/Shipment.js';

function formatTrackingNumber(trackingNumber: string): string {
  const clean = trackingNumber.replace(/\s+/g, '').toUpperCase();
  if (/^LF\d{10}$/.test(clean)) {
    return `${clean.slice(0, 2)} ${clean.slice(2, 6)} ${clean.slice(6, 10)} ${clean.slice(10)}`;
  }
  return clean;
}

export function notificationTypeForStatus(status: ShipmentStatus): NotificationType {
  return `SHIPMENT_${status}` as NotificationType;
}

export interface EmailTemplateInput {
  status: ShipmentStatus;
  trackingNumber: string;
  customerName: string;
  receiverName: string;
  receiverCity: string;
  driverName?: string | null;
}

export function buildShipmentEmail(input: EmailTemplateInput): {
  type: NotificationType;
  subject: string;
  body: string;
} {
  const displayTracking = formatTrackingNumber(input.trackingNumber);
  const type = notificationTypeForStatus(input.status);

  switch (input.status) {
    case 'BOOKED':
      return {
        type,
        subject: `${displayTracking} was booked`,
        body: `Hello ${input.customerName},\n\nYour shipment ${displayTracking} to ${input.receiverName} (${input.receiverCity}) has been booked.\n\nLogiFlow`,
      };
    case 'ASSIGNED':
      return {
        type,
        subject: `${displayTracking} has a driver assigned`,
        body: `Hello ${input.customerName},\n\nDriver ${input.driverName ?? 'from dispatch'} has been assigned to your shipment ${displayTracking} to ${input.receiverCity}.\n\nLogiFlow`,
      };
    case 'PICKED_UP':
      return {
        type,
        subject: `${displayTracking} was picked up`,
        body: `Hello ${input.customerName},\n\nYour shipment ${displayTracking} has been picked up and is heading to ${input.receiverCity}.\n\nLogiFlow`,
      };
    case 'IN_TRANSIT':
      return {
        type,
        subject: `${displayTracking} is in transit`,
        body: `Hello ${input.customerName},\n\nYour shipment ${displayTracking} to ${input.receiverName} (${input.receiverCity}) is now in transit.\n\nLogiFlow`,
      };
    case 'DELIVERED':
      return {
        type,
        subject: `${displayTracking} was delivered`,
        body: `Hello ${input.customerName},\n\nYour shipment ${displayTracking} has been delivered to ${input.receiverName} in ${input.receiverCity}.\n\nLogiFlow`,
      };
    case 'CANCELLED':
      return {
        type,
        subject: `${displayTracking} was cancelled`,
        body: `Hello ${input.customerName},\n\nYour shipment ${displayTracking} to ${input.receiverName} (${input.receiverCity}) has been cancelled.\n\nLogiFlow`,
      };
  }
}
