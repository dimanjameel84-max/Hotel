import {
  calcNightsBetweenDates,
  getLocalTodayIso,
  parseNumericValue,
} from '../../lib/utils';
import type { PaymentMethod } from '../../types';

export type RoomDetailTab = 'stay' | 'reservation';

export type QuickDateAction = 'today' | 'tomorrow' | 'plus1' | 'plus2';

export const STAY_PAY_OPTIONS: PaymentMethod[] = ['نقدي', 'FIB', 'Zaincash', 'Fastpay', 'Qcard'];
export const RES_PAY_OPTIONS: PaymentMethod[] = ['نقدي', 'FIB', 'Zaincash', 'Fastpay', 'Qcard'];

export interface StayFormState {
  companyName: string;
  fromDate: string;
  toDate: string;
  guestName: string;
  phone: string;
  guestsCount: string;
  groupPersonPrice: string;
  price: string;
  discountInput: string;
  paymentMethod: PaymentMethod;
  paidAmount: string;
  notes: string;
}

export interface ResFormState {
  resFromDate: string;
  resToDate: string;
  resCustomerName: string;
  resPhone: string;
  resPrice: string;
  resDeposit: string;
  resPaymentMethod: PaymentMethod;
}

export interface FormSnapshot {
  stay: StayFormState;
  res: ResFormState;
}

export interface InlineStayErrors {
  discount?: string;
  paid?: string;
}

export interface InlineResErrors {
  deposit?: string;
}

export function addDaysToIso(isoDate: string, days: number): string {
  const parts = String(isoDate || '').trim().split('-');
  if (parts.length !== 3) {
    const base = new Date();
    base.setDate(base.getDate() + days);
    const y = base.getFullYear();
    const m = String(base.getMonth() + 1).padStart(2, '0');
    const d = String(base.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  const dt = new Date(Date.UTC(y, m, d));
  if (Number.isNaN(dt.getTime())) return getLocalTodayIso();
  dt.setUTCDate(dt.getUTCDate() + days);
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function getDefaultStayDates(): { fromDate: string; toDate: string } {
  const today = getLocalTodayIso();
  return { fromDate: today, toDate: addDaysToIso(today, 1) };
}

export function normalizeNightsCount(value: number | string, fallback = 1): number {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num) || num < 1) return Math.max(1, Math.round(fallback));
  return num;
}

export function calcDepartureFromNights(fromDate: string, nights: number): string {
  const cleanFrom = String(fromDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanFrom)) return '';
  return addDaysToIso(cleanFrom, normalizeNightsCount(nights, 1));
}

export function buildNightOptions(currentNights: number, maxDefault = 30): number[] {
  const safeCurrent = normalizeNightsCount(currentNights, 1);
  const maxVal = Math.max(maxDefault, safeCurrent);
  const list: number[] = [];
  for (let i = 1; i <= maxVal; i++) list.push(i);
  return list;
}

export function applyQuickDateShortcut(
  currentFrom: string,
  currentTo: string,
  action: QuickDateAction
): { fromDate: string; toDate: string } {
  const today = getLocalTodayIso();
  if (action === 'today') {
    const nextFrom = today;
    const nextTo =
      currentTo && calcNightsBetweenDates(nextFrom, currentTo) > 0
        ? currentTo
        : addDaysToIso(nextFrom, 1);
    return { fromDate: nextFrom, toDate: nextTo };
  }
  if (action === 'tomorrow') {
    const nextFrom = addDaysToIso(today, 1);
    const nextTo =
      currentTo && calcNightsBetweenDates(nextFrom, currentTo) > 0
        ? currentTo
        : addDaysToIso(nextFrom, 1);
    return { fromDate: nextFrom, toDate: nextTo };
  }
  const delta = action === 'plus1' ? 1 : 2;
  const safeFrom = currentFrom || today;
  const baseTo =
    currentTo && calcNightsBetweenDates(safeFrom, currentTo) > 0 ? currentTo : safeFrom;
  return { fromDate: safeFrom, toDate: addDaysToIso(baseTo, delta) };
}

export function isNegativeRawValue(raw: string): boolean {
  return String(raw || '').trim().startsWith('-');
}

export function hasInvalidMoneyChars(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return false;
  if (isNegativeRawValue(trimmed)) return true;
  const num = parseNumericValue(trimmed);
  return Number.isNaN(num) || num < 0;
}

export function computeInlineStayErrors(params: {
  isCompanyLocked: boolean;
  discountInput: string;
  paidAmount: string;
  grossTotal: number;
  finalTotal: number;
  formatMsg: (key: 'rmInlineDiscExceed' | 'rmInlinePaidExceed', vars: Record<string, string>) => string;
  invalidNumMsg: string;
}): InlineStayErrors {
  const errs: InlineStayErrors = {};
  if (params.isCompanyLocked) return errs;

  if (params.discountInput.trim()) {
    if (hasInvalidMoneyChars(params.discountInput)) {
      errs.discount = params.invalidNumMsg;
    } else {
      const discNum = parseNumericValue(params.discountInput);
      if (params.grossTotal >= 0 && discNum > params.grossTotal) {
        errs.discount = params.formatMsg('rmInlineDiscExceed', {
          amt: discNum.toLocaleString(),
          total: params.grossTotal.toLocaleString(),
        });
      }
    }
  }

  if (params.paidAmount.trim()) {
    if (hasInvalidMoneyChars(params.paidAmount)) {
      errs.paid = params.invalidNumMsg;
    } else {
      const paidNum = parseNumericValue(params.paidAmount);
      if (paidNum > params.finalTotal) {
        errs.paid = params.formatMsg('rmInlinePaidExceed', {
          paid: paidNum.toLocaleString(),
          total: params.finalTotal.toLocaleString(),
        });
      }
    }
  }

  return errs;
}

export function computeInlineResErrors(params: {
  resDeposit: string;
  resTotal: number;
  formatMsg: (key: 'rmInlineDepExceed', vars: Record<string, string>) => string;
  invalidNumMsg: string;
}): InlineResErrors {
  const errs: InlineResErrors = {};
  if (!params.resDeposit.trim()) return errs;
  if (hasInvalidMoneyChars(params.resDeposit)) {
    errs.deposit = params.invalidNumMsg;
    return errs;
  }
  const depNum = parseNumericValue(params.resDeposit);
  if (depNum > params.resTotal) {
    errs.deposit = params.formatMsg('rmInlineDepExceed', {
      dep: depNum.toLocaleString(),
      total: params.resTotal.toLocaleString(),
    });
  }
  return errs;
}

export function serializeSnapshot(snapshot: FormSnapshot): string {
  return JSON.stringify({
    stay: {
      companyName: snapshot.stay.companyName.trim(),
      fromDate: snapshot.stay.fromDate,
      toDate: snapshot.stay.toDate,
      guestName: snapshot.stay.guestName.trim(),
      phone: snapshot.stay.phone.trim(),
      guestsCount: snapshot.stay.guestsCount.trim(),
      groupPersonPrice: snapshot.stay.groupPersonPrice.trim(),
      price: snapshot.stay.price.trim(),
      discountInput: snapshot.stay.discountInput.trim(),
      paymentMethod: snapshot.stay.paymentMethod,
      paidAmount: snapshot.stay.paidAmount.trim(),
      notes: snapshot.stay.notes.trim(),
    },
    res: {
      resFromDate: snapshot.res.resFromDate,
      resToDate: snapshot.res.resToDate,
      resCustomerName: snapshot.res.resCustomerName.trim(),
      resPhone: snapshot.res.resPhone.trim(),
      resPrice: snapshot.res.resPrice.trim(),
      resDeposit: snapshot.res.resDeposit.trim(),
      resPaymentMethod: snapshot.res.resPaymentMethod,
    },
  });
}

export interface ValidationFailure {
  titleKey:
    | 'notice'
    | 'rmErrRoomBlockedTitle'
    | 'rmErrDatesTitle'
    | 'rmErrMaintTitle'
    | 'rmAlertWarnDiscTitle'
    | 'rmAlertExceedPaidTitle'
    | 'rmAlertExceedDepTitle';
  msg: string;
}

export function validateStaySubmission(params: {
  mode: 'quick_edit' | 'checkin';
  isBlocked: boolean;
  isMaintenance: boolean;
  isOccupied: boolean;
  guestName: string;
  phone: string;
  fromDate: string;
  toDate: string;
  nights: number;
  inlineErrors: InlineStayErrors;
  t: Record<string, string>;
}): ValidationFailure | null {
  if (params.isBlocked) {
    return {
      titleKey: 'rmErrRoomBlockedTitle',
      msg: params.isMaintenance ? params.t.rmErrMaintCheckinMsg : params.t.rmErrCleanCheckinMsg,
    };
  }
  if (params.mode === 'quick_edit' && !params.isOccupied) {
    return {
      titleKey: 'notice',
      msg: params.t.rmErrEmptyRoomEdit,
    };
  }
  if (!params.guestName.trim()) {
    return { titleKey: 'notice', msg: params.t.rmErrEnterGuest };
  }
  if (params.mode === 'quick_edit' && !params.phone.trim()) {
    return { titleKey: 'notice', msg: params.t.rmErrEnterPhone };
  }
  if (!params.fromDate || !params.toDate) {
    return { titleKey: 'notice', msg: params.t.rmErrGuestDates };
  }
  if (params.nights <= 0) {
    return { titleKey: 'rmErrDatesTitle', msg: params.t.rmErrDatesOrder };
  }
  if (params.inlineErrors.discount) {
    return { titleKey: 'rmAlertWarnDiscTitle', msg: params.inlineErrors.discount };
  }
  if (params.inlineErrors.paid) {
    return { titleKey: 'rmAlertExceedPaidTitle', msg: params.inlineErrors.paid };
  }
  return null;
}

export function validateResSubmission(params: {
  mode: 'quick_edit' | 'confirm';
  isMaintenance: boolean;
  hasSavedReservation: boolean;
  pendingConvertReservation: boolean;
  resCustomerName: string;
  resPhone: string;
  resFromDate: string;
  resToDate: string;
  resNights: number;
  inlineErrors: InlineResErrors;
  t: Record<string, string>;
}): ValidationFailure | null {
  if (params.isMaintenance) {
    return {
      titleKey: 'rmErrMaintTitle',
      msg: params.mode === 'quick_edit' ? params.t.rmErrMaintResEditMsg : params.t.rmErrMaintBookMsg,
    };
  }
  if (params.pendingConvertReservation) {
    return { titleKey: 'notice', msg: params.t.rmErrFixResPending };
  }
  if (params.mode === 'quick_edit' && !params.hasSavedReservation) {
    return { titleKey: 'notice', msg: params.t.rmErrNoResEdit };
  }
  if (!params.resCustomerName.trim()) {
    return { titleKey: 'notice', msg: params.t.rmErrEnterCustomer };
  }
  if (params.mode === 'quick_edit' && !params.resPhone.trim()) {
    return { titleKey: 'notice', msg: params.t.rmErrEnterPhone };
  }
  if (!params.resFromDate || !params.resToDate) {
    return { titleKey: 'notice', msg: params.t.rmErrResDates };
  }
  if (params.resNights <= 0) {
    return { titleKey: 'rmErrDatesTitle', msg: params.t.rmErrResDatesOrder };
  }
  if (params.inlineErrors.deposit) {
    return { titleKey: 'rmAlertExceedDepTitle', msg: params.inlineErrors.deposit };
  }
  return null;
}
