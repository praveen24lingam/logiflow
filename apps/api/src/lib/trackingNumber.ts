import crypto from 'node:crypto';

export function generateTrackingNumber(): string {
  const digits = crypto.randomInt(0, 10_000_000_000);
  return `LF${String(digits).padStart(10, '0')}`;
}
