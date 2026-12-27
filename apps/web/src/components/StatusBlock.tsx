import type { ShipmentStatus } from '../api/types';
import { STATUS_LABELS } from '../lib/format';
import { StatusMark } from './StatusMark';

const BLOCK_CLASSES: Record<ShipmentStatus, string> = {
  BOOKED: 'bg-booked text-paper',
  ASSIGNED: 'bg-assigned text-paper',
  PICKED_UP: 'bg-picked-up text-paper',
  IN_TRANSIT: 'bg-in-transit text-paper',
  DELIVERED: 'bg-delivered text-paper',
  CANCELLED: 'bg-cancelled text-paper',
};

export const STATUS_TINT_CLASSES: Record<ShipmentStatus, string> = {
  BOOKED: 'bg-booked-tint',
  ASSIGNED: 'bg-assigned-tint',
  PICKED_UP: 'bg-picked-up-tint',
  IN_TRANSIT: 'bg-in-transit-tint',
  DELIVERED: 'bg-delivered-tint',
  CANCELLED: 'bg-cancelled-tint',
};

export const STATUS_BORDER_LEFT_CLASSES: Record<ShipmentStatus, string> = {
  BOOKED: 'border-l-4 border-l-booked',
  ASSIGNED: 'border-l-4 border-l-assigned',
  PICKED_UP: 'border-l-4 border-l-picked-up',
  IN_TRANSIT: 'border-l-4 border-l-in-transit',
  DELIVERED: 'border-l-4 border-l-delivered',
  CANCELLED: 'border-l-4 border-l-cancelled',
};

export function StatusBlock({
  status,
  className = '',
}: {
  status: ShipmentStatus;
  className?: string;
}) {
  return (
    <div
      className={`p-4 print:bg-paper print:text-ink print:border-b print:border-ink ${BLOCK_CLASSES[status]} ${className}`.trim()}
    >
      <p className="font-label text-sm font-medium opacity-90">Status</p>
      <p className="mt-1 flex items-center gap-2 font-label text-2xl font-semibold">
        <StatusMark status={status} className="w-6 h-6 shrink-0" />
        <span>{STATUS_LABELS[status]}</span>
      </p>
    </div>
  );
}
