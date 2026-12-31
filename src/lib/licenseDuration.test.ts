import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LICENSE_DURATION_OPTIONS,
  addCalendarMonthsClamped,
  computeLicenseExpiryDate,
  isLicenseExpiredByDate,
  isLifetimeLicense,
} from './licenseDuration.ts';

test('exposes all five requested license duration options in order', () => {
  assert.deepEqual(LICENSE_DURATION_OPTIONS, ['6m', '1y', '2y', '3y', 'lifetime']);
});

test('calculates standard timed durations accurately', () => {
  const base = new Date(2026, 2, 15); // 2026-03-15
  assert.equal(computeLicenseExpiryDate('6m', base), '2026-09-15');
  assert.equal(computeLicenseExpiryDate('1y', base), '2027-03-15');
  assert.equal(computeLicenseExpiryDate('2y', base), '2028-03-15');
  assert.equal(computeLicenseExpiryDate('3y', base), '2029-03-15');
  assert.equal(computeLicenseExpiryDate('lifetime', base), '');
});

test('handles month boundaries, year rollovers, and leap years without overflow', () => {
  // Aug 31 + 6 months -> Feb 28 (non-leap) or Feb 29 (leap)
  assert.equal(computeLicenseExpiryDate('6m', new Date(2026, 7, 31)), '2027-02-28');
  assert.equal(computeLicenseExpiryDate('6m', new Date(2027, 7, 31)), '2028-02-29');

  // Year rollover: Oct 15 + 6 months -> Apr 15 next year
  assert.equal(computeLicenseExpiryDate('6m', new Date(2026, 9, 15)), '2027-04-15');

  // Leap day + 1, 2, 3 years
  const leapDay = new Date(2024, 1, 29);
  assert.equal(computeLicenseExpiryDate('1y', leapDay), '2025-02-28');
  assert.equal(computeLicenseExpiryDate('2y', leapDay), '2026-02-28');
  assert.equal(computeLicenseExpiryDate('3y', leapDay), '2027-02-28');

  // Month-end 31 -> 30-day month clamping
  const jan31 = new Date(2026, 0, 31);
  assert.equal(addCalendarMonthsClamped(jan31, 3).getDate(), 30);
});

test('identifies lifetime licenses and never treats them as expired', () => {
  assert.equal(isLifetimeLicense(true, ''), true);
  assert.equal(isLifetimeLicense(true, '   '), true);
  assert.equal(isLifetimeLicense(true, undefined), true);
  assert.equal(isLifetimeLicense(false, ''), false);
  assert.equal(isLifetimeLicense(true, '2027-06-30'), false);

  // Far-future timestamp still never expires an empty (lifetime) date
  const year2099 = new Date(2099, 11, 31).getTime();
  assert.equal(isLicenseExpiredByDate('', year2099), false);
  assert.equal(isLicenseExpiredByDate(undefined, year2099), false);
});

test('preserves exact expiration checks for existing dated licenses', () => {
  const beforeEnd = new Date('2027-06-30T23:59:59.000').getTime();
  const afterEnd = new Date('2027-07-01T00:00:00.500').getTime();
  assert.equal(isLicenseExpiredByDate('2027-06-30', beforeEnd), false);
  assert.equal(isLicenseExpiredByDate('2027-06-30', afterEnd), true);
  assert.equal(isLicenseExpiredByDate('invalid-date', afterEnd), false);
});
