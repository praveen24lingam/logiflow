import type { ShipmentStatus } from '../api/types';

export const STATUS_LABELS: Record<ShipmentStatus, string> = {
  BOOKED: 'Booked',
  ASSIGNED: 'Driver assigned',
  PICKED_UP: 'Picked up',
  IN_TRANSIT: 'In transit',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const STATUS_ORDER: ShipmentStatus[] = [
  'BOOKED',
  'ASSIGNED',
  'PICKED_UP',
  'IN_TRANSIT',
  'DELIVERED',
];

export const INDIAN_STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
] as const;

export function formatTrackingNumber(trackingNumber: string): string {
  const clean = trackingNumber.replace(/\s+/g, '').toUpperCase();
  if (/^LF\d{10}$/.test(clean)) {
    return `${clean.slice(0, 2)} ${clean.slice(2, 6)} ${clean.slice(6, 10)} ${clean.slice(10)}`;
  }
  return clean;
}

export function trackingNumberAriaLabel(trackingNumber: string): string {
  return `Tracking number ${trackingNumber.replace(/\s+/g, '').toUpperCase().split('').join(' ')}`;
}

export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return phone;
}

export function formatWeightKg(weightGrams: number): string {
  const kg = weightGrams / 1000;
  return `${Number.isInteger(kg) ? kg.toFixed(0) : kg.toFixed(kg < 0.1 ? 3 : 1)} kg`;
}

const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const timeOnlyFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatDateTimeIst(isoString: string): string {
  return dateTimeFormatter.format(new Date(isoString));
}

export function formatDateIst(isoString: string): string {
  return dateFormatter.format(new Date(isoString));
}

export function formatTimeIst(date: Date): string {
  return timeOnlyFormatter.format(date);
}

export function previewExpectedDeliveryDate(
  senderPincode: string,
  receiverPincode: string,
  now: Date = new Date(),
): string | null {
  if (!/^[1-9][0-9]{5}$/.test(senderPincode) || !/^[1-9][0-9]{5}$/.test(receiverPincode)) {
    return null;
  }
  const days = senderPincode[0] === receiverPincode[0] ? 2 : 5;
  const target = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return dateFormatter.format(target);
}
