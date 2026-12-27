import type { ShipmentStatus } from '../api/types';

export interface StatusMarkProps {
  status: ShipmentStatus;
  outline?: boolean;
  className?: string;
}

export function StatusMark({ status, outline = false, className = 'w-4 h-4' }: StatusMarkProps) {
  if (outline) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
        {(status === 'BOOKED' || status === 'ASSIGNED' || status === 'PICKED_UP') && (
          <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="3" />
        )}
        {status === 'IN_TRANSIT' && (
          <path d="M6.5 5.5l12 6.5-12 6.5z" fill="none" stroke="currentColor" strokeWidth="3" />
        )}
        {status === 'DELIVERED' && (
          <path d="M4.5 4.5h15v15h-15z" fill="none" stroke="currentColor" strokeWidth="3" />
        )}
        {status === 'CANCELLED' && (
          <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="4" />
        )}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      {status === 'BOOKED' && (
        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="3" />
      )}
      {status === 'ASSIGNED' && (
        <>
          <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="3" />
          <circle cx="12" cy="12" r="3.5" fill="currentColor" />
        </>
      )}
      {status === 'PICKED_UP' && (
        <>
          <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="3" />
          <path d="M4 12a8 8 0 0 0 16 0z" fill="currentColor" />
        </>
      )}
      {status === 'IN_TRANSIT' && <path d="M5 3l16 9-16 9z" fill="currentColor" />}
      {status === 'DELIVERED' && (
        <>
          <path d="M3 3h18v18H3z" fill="currentColor" />
          <path
            d="M7 12.5l3.5 3.5L17 8.5"
            fill="none"
            stroke="var(--color-paper)"
            strokeWidth="2.5"
          />
        </>
      )}
      {status === 'CANCELLED' && (
        <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="4" />
      )}
    </svg>
  );
}
