export type LicenseDurationOption = '6m' | '1y' | '2y' | '3y' | 'lifetime';

export const LICENSE_DURATION_OPTIONS: readonly LicenseDurationOption[] = [
  '6m',
  '1y',
  '2y',
  '3y',
  'lifetime',
] as const;

/**
 * Format a Date as YYYY-MM-DD in local calendar time to avoid UTC off-by-one shifts.
 */
export function formatIsoDateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Add calendar months accurately, clamping the day to the last day of the target month
 * so month-end dates (e.g. Aug 31 + 6 months) and leap days (Feb 29 + 1 year) never overflow.
 */
export function addCalendarMonthsClamped(baseDate: Date, monthsToAdd: number): Date {
  const year = baseDate.getFullYear();
  const month = baseDate.getMonth();
  const day = baseDate.getDate();

  const totalMonths = month + monthsToAdd;
  const targetYear = year + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;

  const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);

  return new Date(targetYear, targetMonth, clampedDay);
}

/**
 * Compute the license expiry date string ('YYYY-MM-DD') for a duration option,
 * or '' (no expiration date) for a lifetime license.
 */
export function computeLicenseExpiryDate(
  duration: LicenseDurationOption,
  baseDate: Date = new Date()
): string {
  switch (duration) {
    case '6m':
      return formatIsoDateLocal(addCalendarMonthsClamped(baseDate, 6));
    case '1y':
      return formatIsoDateLocal(addCalendarMonthsClamped(baseDate, 12));
    case '2y':
      return formatIsoDateLocal(addCalendarMonthsClamped(baseDate, 24));
    case '3y':
      return formatIsoDateLocal(addCalendarMonthsClamped(baseDate, 36));
    case 'lifetime':
      return '';
  }
}

/**
 * Determine whether a license state represents an active lifetime license
 * using the existing schema (licenseActive === true && licenseExpiryDate === '').
 */
export function isLifetimeLicense(
  active: boolean | undefined,
  expiryDate: string | null | undefined
): boolean {
  return Boolean(active) && String(expiryDate || '').trim() === '';
}

/**
 * Check whether an explicit YYYY-MM-DD expiry date has passed.
 * Empty/lifetime expiry dates always return false (never expired).
 */
export function isLicenseExpiredByDate(
  expiryDate: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  const cleaned = String(expiryDate || '').trim();
  if (!cleaned) return false;
  const expMs = new Date(`${cleaned}T23:59:59.999`).getTime();
  if (Number.isNaN(expMs)) return false;
  return nowMs > expMs;
}
