import type { ShipmentStatus } from '../api/types';
import { STATUS_LABELS } from '../lib/format';
import { StatusMark } from './StatusMark';

const TAG_CLASSES: Record<ShipmentStatus, string> = {
  BOOKED: 'text-booked bg-booked-tint',
  ASSIGNED: 'text-assigned bg-assigned-tint',
  PICKED_UP: 'text-picked-up bg-picked-up-tint',
  IN_TRANSIT: 'text-in-transit bg-in-transit-tint',
  DELIVERED: 'text-delivered bg-delivered-tint',
  CANCELLED: 'text-cancelled bg-cancelled-tint',
};

export function StatusTag({ status, className = '' }: { status: ShipmentStatus; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-2 px-2 py-1 text-sm font-medium rounded-none ${TAG_CLASSES[status]} ${className}`.trim()}
    >
      <StatusMark status={status} className="w-4 h-4 shrink-0" />
      <span>{STATUS_LABELS[status]}</span>
    </span>
  );
}
