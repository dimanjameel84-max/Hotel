import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addDaysToIso,
  applyQuickDateShortcut,
  buildNightOptions,
  calcDepartureFromNights,
  computeInlineResErrors,
  computeInlineStayErrors,
  normalizeNightsCount,
  serializeSnapshot,
  validateResSubmission,
  validateStaySubmission,
} from '../components/roomDetail/helpers';
import { ar } from './locales/ar';
import { calcNightsBetweenDates, formatDateWithWeekday } from './utils';

const fmt = (key: string, vars: Record<string, string>) => {
  let out = (ar as Record<string, string>)[key] || key;
  for (const [k, v] of Object.entries(vars)) out = out.replace(`{${k}}`, v);
  return out;
};

test('addDaysToIso handles month/year rollovers safely', () => {
  assert.equal(addDaysToIso('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysToIso('2026-02-28', 2), '2026-03-02');
});

test('applyQuickDateShortcut supports today, tomorrow, +1, +2 nights', () => {
  const nextPlus1 = applyQuickDateShortcut('2026-12-10', '2026-12-12', 'plus1');
  assert.deepEqual(nextPlus1, { fromDate: '2026-12-10', toDate: '2026-12-13' });

  const nextPlus2 = applyQuickDateShortcut('2026-12-10', '2026-12-10', 'plus2');
  assert.deepEqual(nextPlus2, { fromDate: '2026-12-10', toDate: '2026-12-12' });

  const nextToday = applyQuickDateShortcut('2025-01-01', '2025-01-02', 'today');
  assert.ok(nextToday.fromDate < nextToday.toDate);
});

test('computeInlineStayErrors flags discount and paid overflows without clearing values', () => {
  const errs = computeInlineStayErrors({
    isCompanyLocked: false,
    discountInput: '150000',
    paidAmount: '120000',
    grossTotal: 100000,
    finalTotal: 100000,
    formatMsg: (k, v) => fmt(k, v),
    invalidNumMsg: ar.rmErrInvalidNum,
  });
  assert.ok(errs.discount);
  assert.ok(errs.paid);

  const negativeErrs = computeInlineStayErrors({
    isCompanyLocked: false,
    discountInput: '-500',
    paidAmount: '50000',
    grossTotal: 100000,
    finalTotal: 100000,
    formatMsg: (k, v) => fmt(k, v),
    invalidNumMsg: ar.rmErrInvalidNum,
  });
  assert.equal(negativeErrs.discount, ar.rmErrInvalidNum);
  assert.equal(negativeErrs.paid, undefined);

  const groupErrs = computeInlineStayErrors({
    isCompanyLocked: true,
    discountInput: '999999',
    paidAmount: '999999',
    grossTotal: 0,
    finalTotal: 0,
    formatMsg: (k, v) => fmt(k, v),
    invalidNumMsg: ar.rmErrInvalidNum,
  });
  assert.deepEqual(groupErrs, {});
});

test('computeInlineResErrors flags deposit overflow and negative amounts', () => {
  const errs = computeInlineResErrors({
    resDeposit: '90000',
    resTotal: 80000,
    formatMsg: (k, v) => fmt(k, v),
    invalidNumMsg: ar.rmErrInvalidNum,
  });
  assert.ok(errs.deposit);

  const ok = computeInlineResErrors({
    resDeposit: '40000',
    resTotal: 80000,
    formatMsg: (k, v) => fmt(k, v),
    invalidNumMsg: ar.rmErrInvalidNum,
  });
  assert.equal(ok.deposit, undefined);
});

test('validateStaySubmission blocks empty room quick edit, bad dates, and inline errors', () => {
  const emptyEdit = validateStaySubmission({
    mode: 'quick_edit',
    isBlocked: false,
    isMaintenance: false,
    isOccupied: false,
    guestName: 'أحمد',
    phone: '7501234567',
    fromDate: '2026-12-28',
    toDate: '2026-12-29',
    nights: 1,
    inlineErrors: {},
    t: ar,
  });
  assert.equal(emptyEdit?.msg, ar.rmErrEmptyRoomEdit);

  const badDates = validateStaySubmission({
    mode: 'checkin',
    isBlocked: false,
    isMaintenance: false,
    isOccupied: false,
    guestName: 'أحمد',
    phone: '7501234567',
    fromDate: '2026-12-29',
    toDate: '2026-12-28',
    nights: 0,
    inlineErrors: {},
    t: ar,
  });
  assert.equal(badDates?.msg, ar.rmErrDatesOrder);
});

test('validateResSubmission blocks quick edit without saved booking and pending conversion', () => {
  const noSaved = validateResSubmission({
    mode: 'quick_edit',
    isMaintenance: false,
    hasSavedReservation: false,
    pendingConvertReservation: false,
    resCustomerName: 'سارة',
    resPhone: '7501234567',
    resFromDate: '2026-12-28',
    resToDate: '2026-12-29',
    resNights: 1,
    inlineErrors: {},
    t: ar,
  });
  assert.equal(noSaved?.msg, ar.rmErrNoResEdit);

  const pending = validateResSubmission({
    mode: 'confirm',
    isMaintenance: false,
    hasSavedReservation: true,
    pendingConvertReservation: true,
    resCustomerName: 'سارة',
    resPhone: '7501234567',
    resFromDate: '2026-12-28',
    resToDate: '2026-12-29',
    resNights: 1,
    inlineErrors: {},
    t: ar,
  });
  assert.equal(pending?.msg, ar.rmErrFixResPending);
});

test('serializeSnapshot ignores surrounding whitespace for accurate dirty tracking', () => {
  const a = serializeSnapshot({
    stay: {
      companyName: ' شركة أ ',
      fromDate: '2026-12-28',
      toDate: '2026-12-29',
      guestName: ' علي ',
      phone: '7501234567',
      guestsCount: '1',
      groupPersonPrice: '',
      price: '50000',
      discountInput: '',
      paymentMethod: 'نقدي',
      paidAmount: '',
      notes: ' ملاحظة ',
    },
    res: {
      resFromDate: '2026-12-28',
      resToDate: '2026-12-29',
      resCustomerName: '',
      resPhone: '',
      resPrice: '',
      resDeposit: '',
      resPaymentMethod: 'FIB',
    },
  });
  const b = serializeSnapshot({
    stay: {
      companyName: 'شركة أ',
      fromDate: '2026-12-28',
      toDate: '2026-12-29',
      guestName: 'علي',
      phone: '7501234567',
      guestsCount: '1',
      groupPersonPrice: '',
      price: '50000',
      discountInput: '',
      paymentMethod: 'نقدي',
      paidAmount: '',
      notes: 'ملاحظة',
    },
    res: {
      resFromDate: '2026-12-28',
      resToDate: '2026-12-29',
      resCustomerName: '',
      resPhone: '',
      resPrice: '',
      resDeposit: '',
      resPaymentMethod: 'FIB',
    },
  });
  assert.equal(a, b);
});

test('calcDepartureFromNights and night options stay strictly consistent with date difference', () => {
  assert.equal(normalizeNightsCount(0, 1), 1);
  assert.equal(normalizeNightsCount(-3, 2), 2);
  assert.equal(normalizeNightsCount('4', 1), 4);

  const dep = calcDepartureFromNights('2026-12-29', 2);
  assert.equal(dep, '2026-12-31');
  assert.equal(calcNightsBetweenDates('2026-12-29', dep), 2);

  const depRollover = calcDepartureFromNights('2026-12-29', 5);
  assert.equal(depRollover, '2027-01-03');
  assert.equal(calcNightsBetweenDates('2026-12-29', depRollover), 5);

  const optsDefault = buildNightOptions(3, 30);
  assert.equal(optsDefault.length, 30);
  assert.equal(optsDefault[0], 1);
  assert.equal(optsDefault[29], 30);

  const optsLarge = buildNightOptions(45, 30);
  assert.equal(optsLarge.length, 45);
  assert.equal(optsLarge[44], 45);
});

test('formatDateWithWeekday formats weekday and DD/MM/YYYY across ar, en, ckb, and kmr', () => {
  assert.equal(formatDateWithWeekday('2026-12-29', 'ar'), 'الثلاثاء 29/12/2026');
  assert.equal(formatDateWithWeekday('2026-12-31', 'ar'), 'الخميس 31/12/2026');
  assert.equal(formatDateWithWeekday('2026-12-29', 'en'), 'Tuesday 29/12/2026');
  assert.equal(formatDateWithWeekday('2026-12-29', 'ckb'), 'سێشەممە 29/12/2026');
  assert.equal(formatDateWithWeekday('2026-12-29', 'kmr'), 'سێشەمبی 29/12/2026');
  assert.equal(formatDateWithWeekday('', 'ar'), '');
});
