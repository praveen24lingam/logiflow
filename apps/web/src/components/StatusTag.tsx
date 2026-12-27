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
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-pill ${TAG_CLASSES[status]} ${className}`.trim()}
    >
      <StatusMark status={status} className="w-3.5 h-3.5 shrink-0" />
      <span>{STATUS_LABELS[status]}</span>
    </span>
  );
}
