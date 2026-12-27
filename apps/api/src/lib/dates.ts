const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns the calendar date (YYYY-MM-DD) in Indian Standard Time (UTC+05:30).
 */
export function toIstDateString(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ist.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Calculates expected delivery at 23:59:59 IST:
 * 2 days after booking when both PIN codes share the first digit, otherwise 5 days.
 */
export function calculateExpectedDeliveryAt(
  bookedAt: Date,
  senderPincode: string,
  receiverPincode: string,
): Date {
  const daysToAdd = senderPincode[0] === receiverPincode[0] ? 2 : 5;
  const ist = new Date(bookedAt.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth();
  const day = ist.getUTCDate() + daysToAdd;

  // Build 23:59:59 IST in UTC by subtracting the IST offset.
  const endOfIstDayUtcMs = Date.UTC(year, month, day, 23, 59, 59, 0) - IST_OFFSET_MS;
  return new Date(endOfIstDayUtcMs);
}

/**
 * Returns UTC [start, end] bounds for inclusive IST booking days (YYYY-MM-DD).
 */
export function istDayRange(
  fromDay?: string,
  toDay?: string,
): { $gte?: Date; $lte?: Date } {
  const range: { $gte?: Date; $lte?: Date } = {};
  if (fromDay) {
    const [y, m, d] = fromDay.split('-').map(Number);
    if (y !== undefined && m !== undefined && d !== undefined) {
      range.$gte = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) - IST_OFFSET_MS);
    }
  }
  if (toDay) {
    const [y, m, d] = toDay.split('-').map(Number);
    if (y !== undefined && m !== undefined && d !== undefined) {
      range.$lte = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - IST_OFFSET_MS);
    }
  }
  return range;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}
