import { formatTrackingNumber, trackingNumberAriaLabel } from '../lib/format';

export function TrackingNumber({
  value,
  className = '',
}: {
  value: string;
  className?: string;
}) {
  return (
    <span
      aria-label={trackingNumberAriaLabel(value)}
      className={`tabular-nums whitespace-nowrap ${className}`.trim()}
    >
      {formatTrackingNumber(value)}
    </span>
  );
}
