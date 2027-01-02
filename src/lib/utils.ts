import {
  formatTemplate,
  getLanguageMeta,
  getSavedLanguage,
  TRANSLATIONS,
  translateBackendMessage,
  translateRoomType,
} from './i18n';
import type { HotelBrandInfo, PaymentMethod, RoomData } from '../types';

export const PROGRAM_ICON_URL = '/pwa-512x512.png';
export const PROGRAM_SUPPORT_PHONE_DISPLAY = '009647701608277';

export function getEffectiveLogoSrc(brand?: Partial<HotelBrandInfo> | null): string {
  const candidate = String(brand?.hotelLogo || '').trim();
  if (candidate && candidate !== '/pwa-192x192.png') {
    return candidate;
  }
  return PROGRAM_ICON_URL;
}

export function convertLocalizedDigits(str: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const idxAr = arabicDigits.indexOf(ch);
    const idxFa = persianDigits.indexOf(ch);
    if (idxAr !== -1) out += String(idxAr);
    else if (idxFa !== -1) out += String(idxFa);
    else out += ch;
  }
  return out;
}

export function parseNumericValue(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isNaN(val) ? 0 : val;
  let normalized = convertLocalizedDigits(String(val).trim())
    .replace(/\s+/g, '')
    .replace(/,/g, '');
  if (/^-?\d+\.\d{3}$/.test(normalized)) {
    normalized = normalized.replace('.', '');
  }
  const num = Number(normalized.replace(/[^\d.-]/g, ''));
  return Number.isNaN(num) ? 0 : num;
}

export function normalizeBedsFormula(val: string, fallback = '1'): string {
  const cleaned = convertLocalizedDigits(String(val || '').trim())
    .replace(/\s+/g, '')
    .replace(/[^0-9+]/g, '')
    .replace(/\+{2,}/g, '+')
    .replace(/^\+|\+$/g, '');
  return cleaned || fallback;
}

export function parseDateToUtcMs(dateStr: string): number {
  if (!dateStr) return NaN;
  const parts = String(dateStr).trim().split('-');
  if (parts.length !== 3) {
    const d = new Date(dateStr);
    return Number.isNaN(d.getTime())
      ? NaN
      : Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  return Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(day) ? NaN : Date.UTC(y, m, day);
}

export function calcNightsBetweenDates(fromStr: string, toStr: string): number {
  const ms1 = parseDateToUtcMs(fromStr);
  const ms2 = parseDateToUtcMs(toStr);
  if (Number.isNaN(ms1) || Number.isNaN(ms2) || ms2 <= ms1) return 0;
  return Math.round((ms2 - ms1) / 86400000);
}

const WEEKDAY_NAMES_BY_LANG: Record<string, string[]> = {
  ar: ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  ckb: ['یەکشەممە', 'دووشەممە', 'سێشەممە', 'چوارشەممە', 'پێنجشەممە', 'هەینی', 'شەممە'],
  kmr: ['یەکشەمبی', 'دووشەمبی', 'سێشەمبی', 'چوارشەمبی', 'پێنجشەمبی', 'ئەینی', 'شەمبی'],
};

export function formatDateWithWeekday(isoDate: string | undefined | null, lang?: string): string {
  const raw = String(isoDate || '').trim();
  if (!raw) return '';
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return raw;
  const y = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const d = parseInt(match[3], 10);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return raw;
  const activeLang = lang || getSavedLanguage();
  const names = WEEKDAY_NAMES_BY_LANG[activeLang] || WEEKDAY_NAMES_BY_LANG.ar;
  const weekday = names[dt.getUTCDay()] || '';
  const formattedDate = `${match[3]}/${match[2]}/${match[1]}`;
  return weekday ? `${weekday} ${formattedDate}` : formattedDate;
}

export function hasBookingOverlap(
  stayFromVal: string,
  stayToVal: string,
  resFromVal: string,
  resToVal: string
): boolean {
  const s1 = parseDateToUtcMs(stayFromVal);
  const s2 = parseDateToUtcMs(stayToVal);
  const r1 = parseDateToUtcMs(resFromVal);
  const r2 = parseDateToUtcMs(resToVal);
  if (Number.isNaN(s1) || Number.isNaN(s2) || Number.isNaN(r1) || Number.isNaN(r2)) return false;
  return s1 < r2 && r1 < s2;
}

export function formatWhatsappPhone(phoneRaw: string): string {
  const str = String(phoneRaw || '').trim();
  if (!str) return '';
  let clean = convertLocalizedDigits(str).replace(/[^\d+]/g, '');
  if (clean.startsWith('+')) clean = clean.slice(1);
  else if (clean.startsWith('00')) clean = clean.slice(2);
  else if (clean.startsWith('07') && clean.length === 11) clean = '964' + clean.slice(1);
  else if (/^(75|77|78|79)\d{8}$/.test(clean)) clean = '964' + clean;
  return clean.replace(/[^\d]/g, '');
}

export function buildWhatsappInquiryUrl(phoneRaw: string, roomNumber: string, roomType: string): string {
  const cleanPhone = formatWhatsappPhone(phoneRaw);
  const lang = getSavedLanguage();
  const msg = formatTemplate(TRANSLATIONS[lang].whatsappInquiryMsg, {
    roomNumber,
    roomType: translateRoomType(roomType, lang),
  });
  const encoded = encodeURIComponent(msg);
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildWhatsappDirectUrl(phoneRaw: string): string {
  const cleanPhone = formatWhatsappPhone(phoneRaw);
  return cleanPhone ? `https://wa.me/${cleanPhone}` : '';
}

export function normalizePaymentMethod(val: string, fallback: PaymentMethod): PaymentMethod {
  const raw = String(val || '').trim();
  const allowed: PaymentMethod[] = ['نقدي', 'FIB', 'Zaincash', 'Fastpay', 'Qcard'];
  if (allowed.includes(raw as PaymentMethod)) return raw as PaymentMethod;
  const lower = raw.toLowerCase();
  if (lower.includes('fib')) return 'FIB';
  if (lower.includes('zain') || lower.includes('زين')) return 'Zaincash';
  if (lower.includes('fast') || lower.includes('فاست')) return 'Fastpay';
  if (lower.includes('qcard') || lower.includes('كي')) return 'Qcard';
  if (lower.includes('نقد') || lower.includes('cash')) return 'نقدي';
  return fallback;
}

export function getNextInvoiceSerialNumber(): string {
  const key = 'rtm_settlement_invoice_serial_counter';
  let next = 1;
  try {
    next = (parseInt(localStorage.getItem(key) || '0', 10) || 0) + 1;
    localStorage.setItem(key, String(next));
  } catch {
    // ignore storage limits
  }
  return `INV-${String(next).padStart(4, '0')}`;
}

export function isSafeHttpUrl(url: string): boolean {
  const raw = String(url || '').trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeMapUrl(rawInput: string): string {
  const s = convertLocalizedDigits(String(rawInput || '').trim());
  if (!s) return '';
  const coordMatch = s.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${coordMatch[1]},${coordMatch[2]}`)}`;
  }
  return isSafeHttpUrl(s) ? s : '';
}

export function collectHotelUniquePhones(brand?: Partial<HotelBrandInfo> | null): string[] {
  if (!brand) return [];
  const rawList: string[] = [];
  if (Array.isArray(brand.hotelPhones) && brand.hotelPhones.length > 0) {
    rawList.push(...brand.hotelPhones);
  } else {
    if (brand.hotelPhone1) rawList.push(brand.hotelPhone1);
    if (brand.hotelPhone2) rawList.push(brand.hotelPhone2);
    if (brand.hotelPhone3) rawList.push(brand.hotelPhone3);
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const cleaned = String(item || '').trim();
    if (!cleaned) continue;
    const key = cleaned.replace(/\s+/g, '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

export function getLocalTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getLocalFirstDayOfMonthIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function formatTimeShort(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function getRoomDueStatus(
  room: Pick<RoomData, 'status' | 'toDate'>,
  todayIso?: string
): 'overdue' | 'today' | '' {
  if (String(room?.status || '').trim() !== 'مشغولة') return '';
  const to = String(room?.toDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(to)) return '';
  const today = todayIso || getLocalTodayIso();
  if (to < today) return 'overdue';
  if (to === today) return 'today';
  return '';
}

export interface StayPricingResult {
  isGroup: boolean;
  guestsCount: number;
  nights: number;
  personPrice: number;
  nightlyRate: number;
  grossTotal: number;
  discountType: 'percent' | 'amount';
  discountPercent: number;
  discountAmount: number;
  finalTotal: number;
  paidAmount: number;
  remainingAmount: number;
}

export function computeStayPricing(params: {
  companyName: string;
  nights: number;
  guestsCount: number;
  personPrice: number;
  baseNightlyPrice: number;
  discountType?: 'percent' | 'amount';
  discountInput?: number;
  paidInput?: number;
}): StayPricingResult {
  const isGroup = String(params.companyName || '').trim().length > 0;
  const nights = Math.max(0, Math.round(params.nights || 0));
  const guestsCount = Math.max(1, Math.round(params.guestsCount || 1));
  const personPrice = isGroup ? Math.max(0, Math.round(params.personPrice || 0)) : 0;
  const basePrice = Math.max(0, Math.round(params.baseNightlyPrice || 0));
  const nightlyRate = isGroup ? (personPrice > 0 ? personPrice * guestsCount : basePrice) : basePrice;
  const grossTotal = Math.max(0, nights * nightlyRate);

  if (isGroup) {
    return {
      isGroup: true,
      guestsCount,
      nights,
      personPrice,
      nightlyRate,
      grossTotal,
      discountType: 'amount',
      discountPercent: 0,
      discountAmount: 0,
      finalTotal: grossTotal,
      paidAmount: 0,
      remainingAmount: 0,
    };
  }

  const discountType: 'percent' | 'amount' =
    params.discountType === 'percent' ? 'percent' : 'amount';
  const rawDisc = Math.max(0, Number(params.discountInput || 0));

  let discountPercent = 0;
  let discountAmount = 0;
  if (discountType === 'amount') {
    discountAmount = Math.min(grossTotal, Math.round(rawDisc));
    discountPercent =
      grossTotal > 0 ? Math.round((discountAmount / grossTotal) * 10000) / 100 : 0;
  } else {
    discountPercent = Math.min(100, rawDisc);
    discountAmount = Math.round((grossTotal * discountPercent) / 100);
  }

  const finalTotal = Math.max(0, grossTotal - discountAmount);
  const rawPaid = Math.max(0, Math.round(params.paidInput || 0));
  const paidAmount = Math.min(finalTotal, rawPaid);
  const remainingAmount = Math.max(0, finalTotal - paidAmount);

  return {
    isGroup: false,
    guestsCount,
    nights,
    personPrice: 0,
    nightlyRate,
    grossTotal,
    discountType,
    discountPercent,
    discountAmount,
    finalTotal,
    paidAmount,
    remainingAmount,
  };
}

export function computeStoredRoomPricing(room: RoomData): StayPricingResult {
  const nights =
    calcNightsBetweenDates(room.fromDate, room.toDate) ||
    Math.max(0, Math.round(parseNumericValue(room.nights)));
  const guestsCount = Math.max(1, Math.round(parseNumericValue(room.guestsCount) || 1));
  const company = String(room.companyName || '').trim();
  const personPrice = parseNumericValue(room.groupPersonPrice);
  const basePrice = parseNumericValue(room.price);
  const savedPct = parseNumericValue(room.discountPercent);
  const savedAmt = parseNumericValue(room.discountAmount);
  const discountType: 'percent' | 'amount' =
    savedAmt > 0 ? 'amount' : savedPct > 0 ? 'percent' : 'amount';
  const discountInput = savedAmt > 0 ? savedAmt : savedPct;

  const computed = computeStayPricing({
    companyName: company,
    nights,
    guestsCount,
    personPrice,
    baseNightlyPrice: basePrice,
    discountType,
    discountInput,
    paidInput: parseNumericValue(room.paidAmount),
  });

  // Respect explicit stored totalAmount when positive and non-zero
  const storedTotal = parseNumericValue(room.totalAmount);
  if (computed.finalTotal === 0 && storedTotal > 0) {
    return {
      ...computed,
      finalTotal: storedTotal,
      paidAmount: company ? 0 : Math.min(storedTotal, parseNumericValue(room.paidAmount)),
      remainingAmount: company
        ? 0
        : Math.max(0, storedTotal - Math.min(storedTotal, parseNumericValue(room.paidAmount))),
    };
  }
  return computed;
}

/* ==================== Self-Contained QR Matrix & PNG Generator ==================== */

export function createQrMatrix(text: string, ecLevel: 'M' | 'H' = 'M'): number[][] | null {
  const strText = String(text || '');
  let bytes: number[];
  if (typeof TextEncoder !== 'undefined') {
    bytes = Array.from(new TextEncoder().encode(strText));
  } else {
    const utf8 = unescape(encodeURIComponent(strText));
    bytes = [];
    for (let i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i) & 0xff);
  }
  if (bytes.length === 0) return null;

  const VERSIONS_M: Array<[number, number, number, number, number, number, number[]] | null> = [
    null,
    [26, 10, 1, 16, 0, 0, []],
    [44, 16, 1, 28, 0, 0, [6, 18]],
    [70, 26, 1, 44, 0, 0, [6, 22]],
    [100, 18, 2, 32, 0, 0, [6, 26]],
    [134, 24, 2, 43, 0, 0, [6, 30]],
    [172, 16, 4, 27, 0, 0, [6, 34]],
    [196, 18, 4, 31, 0, 0, [6, 22, 38]],
    [242, 22, 2, 38, 2, 39, [6, 24, 42]],
    [292, 22, 3, 36, 2, 37, [6, 26, 46]],
    [346, 26, 4, 43, 1, 44, [6, 28, 50]],
    [404, 30, 1, 50, 4, 51, [6, 30, 54]],
    [466, 22, 6, 36, 2, 37, [6, 32, 58]],
    [532, 22, 8, 37, 1, 38, [6, 34, 62]],
    [581, 24, 4, 40, 5, 41, [6, 26, 46, 66]],
  ];

  const VERSIONS_H: Array<[number, number, number, number, number, number, number[]] | null> = [
    null,
    [26, 17, 1, 9, 0, 0, []],
    [44, 28, 1, 16, 0, 0, [6, 18]],
    [70, 22, 2, 13, 0, 0, [6, 22]],
    [100, 16, 4, 9, 0, 0, [6, 26]],
    [134, 22, 2, 11, 2, 12, [6, 30]],
    [172, 28, 4, 15, 0, 0, [6, 34]],
    [196, 26, 4, 13, 1, 14, [6, 22, 38]],
    [242, 26, 4, 14, 2, 15, [6, 24, 42]],
    [292, 24, 4, 12, 4, 13, [6, 26, 46]],
    [346, 28, 6, 15, 2, 16, [6, 28, 50]],
    [404, 24, 3, 12, 8, 13, [6, 30, 54]],
    [466, 28, 7, 14, 4, 15, [6, 32, 58]],
    [532, 22, 12, 11, 4, 12, [6, 34, 62]],
    [581, 24, 11, 12, 5, 13, [6, 26, 46, 66]],
    [655, 24, 11, 12, 7, 13, [6, 26, 48, 70]],
    [733, 30, 3, 15, 13, 16, [6, 26, 50, 74]],
    [815, 28, 2, 14, 17, 15, [6, 30, 54, 78]],
    [901, 28, 2, 14, 19, 15, [6, 30, 56, 82]],
  ];

  const VERSIONS = ecLevel === 'H' ? VERSIONS_H : VERSIONS_M;

  let ver = 1;
  for (let v = 1; v < VERSIONS.length; v++) {
    const sp0 = VERSIONS[v]!;
    const capData = sp0[2] * sp0[3] + sp0[4] * sp0[5];
    const charBits = v <= 9 ? 8 : 16;
    if (4 + charBits + bytes.length * 8 <= capData * 8) {
      ver = v;
      break;
    }
    if (v === VERSIONS.length - 1) ver = v;
  }
  const sp = VERSIONS[ver]!;
  const size = ver * 4 + 17;
  const totalDataCw = sp[2] * sp[3] + sp[4] * sp[5];

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let b = len - 1; b >= 0; b--) bits.push((val >>> b) & 1);
  };
  pushBits(4, 4);
  pushBits(Math.min(bytes.length, totalDataCw - 2), ver <= 9 ? 8 : 16);
  for (let j = 0; j < bytes.length && bits.length + 8 <= totalDataCw * 8; j++) {
    pushBits(bytes[j], 8);
  }
  const maxBits = totalDataCw * 8;
  for (let t = 0; t < 4 && bits.length < maxBits; t++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  let pi = 0;
  while (bits.length < maxBits) {
    pushBits(padBytes[pi % 2], 8);
    pi++;
  }
  const dataCw: number[] = [];
  for (let k = 0; k < bits.length; k += 8) {
    let byteVal = 0;
    for (let bb = 0; bb < 8; bb++) byteVal = (byteVal << 1) | bits[k + bb];
    dataCw.push(byteVal);
  }

  const EXP = new Array<number>(512);
  const LOG = new Array<number>(256);
  let gx = 1;
  for (let e = 0; e < 255; e++) {
    EXP[e] = gx;
    LOG[gx] = e;
    gx <<= 1;
    if (gx & 0x100) gx ^= 0x11d;
  }
  for (let e2 = 255; e2 < 512; e2++) EXP[e2] = EXP[e2 - 255];

  const gfMul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);
  const rsGenPoly = (deg: number) => {
    let poly = [1];
    for (let ii = 0; ii < deg; ii++) {
      const next = new Array<number>(poly.length + 1).fill(0);
      const factor = EXP[ii];
      for (let jj = 0; jj < poly.length; jj++) {
        next[jj] ^= poly[jj];
        next[jj + 1] ^= gfMul(poly[jj], factor);
      }
      poly = next;
    }
    return poly;
  };
  const rsEncode = (data: number[], ecLen: number) => {
    const gen = rsGenPoly(ecLen);
    const res = data.slice();
    for (let z = 0; z < ecLen; z++) res.push(0);
    for (let ii = 0; ii < data.length; ii++) {
      const coef = res[ii];
      if (coef !== 0) {
        for (let jj = 0; jj < gen.length; jj++) res[ii + jj] ^= gfMul(gen[jj], coef);
      }
    }
    return res.slice(data.length);
  };

  const blocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;
  for (let b1 = 0; b1 < sp[2]; b1++) {
    const blk1 = dataCw.slice(offset, offset + sp[3]);
    offset += sp[3];
    blocks.push(blk1);
    ecBlocks.push(rsEncode(blk1, sp[1]));
  }
  for (let b2 = 0; b2 < sp[4]; b2++) {
    const blk2 = dataCw.slice(offset, offset + sp[5]);
    offset += sp[5];
    blocks.push(blk2);
    ecBlocks.push(rsEncode(blk2, sp[1]));
  }

  const finalCw: number[] = [];
  const maxDataLen = Math.max(sp[3], sp[5]);
  for (let c = 0; c < maxDataLen; c++) {
    for (let bi = 0; bi < blocks.length; bi++) {
      if (c < blocks[bi].length) finalCw.push(blocks[bi][c]);
    }
  }
  for (let c2 = 0; c2 < sp[1]; c2++) {
    for (let bi2 = 0; bi2 < ecBlocks.length; bi2++) finalCw.push(ecBlocks[bi2][c2]);
  }

  const allBits: number[] = [];
  for (let fi = 0; fi < finalCw.length; fi++) {
    for (let fb = 7; fb >= 0; fb--) allBits.push((finalCw[fi] >>> fb) & 1);
  }
  const REM = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0, 0, 0, 0, 3, 3, 3, 3, 3];
  for (let rr = 0; rr < (REM[ver] || 0); rr++) allBits.push(0);

  const mat: number[][] = [];
  const isFn: boolean[][] = [];
  for (let ri = 0; ri < size; ri++) {
    mat.push(new Array<number>(size).fill(-1));
    isFn.push(new Array<boolean>(size).fill(false));
  }
  const setFn = (r: number, c: number, val: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    mat[r][c] = val ? 1 : 0;
    isFn[r][c] = true;
  };
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const col = left + dc;
        if (r < 0 || col < 0 || r >= size || col >= size) continue;
        const dark =
          dr >= 0 &&
          dr <= 6 &&
          dc >= 0 &&
          dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFn(r, col, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  const coords = sp[6];
  for (let ai = 0; ai < coords.length; ai++) {
    for (let aj = 0; aj < coords.length; aj++) {
      const cr = coords[ai];
      const cc = coords[aj];
      if ((cr === 6 && cc === 6) || (cr === 6 && cc === size - 7) || (cr === size - 7 && cc === 6)) continue;
      for (let dr2 = -2; dr2 <= 2; dr2++) {
        for (let dc2 = -2; dc2 <= 2; dc2++) {
          setFn(cr + dr2, cc + dc2, Math.max(Math.abs(dr2), Math.abs(dc2)) === 2 || (dr2 === 0 && dc2 === 0));
        }
      }
    }
  }
  for (let ti = 8; ti < size - 8; ti++) {
    setFn(6, ti, ti % 2 === 0);
    setFn(ti, 6, ti % 2 === 0);
  }
  setFn(size - 8, 8, true);
  for (let f1 = 0; f1 < 9; f1++) {
    if (f1 !== 6) {
      setFn(8, f1, false);
      setFn(f1, 8, false);
    }
  }
  for (let f2 = 0; f2 < 8; f2++) {
    setFn(8, size - 1 - f2, false);
    if (f2 < 7) setFn(size - 1 - f2, 8, false);
  }
  if (ver >= 7) {
    for (let va = 0; va < 6; va++) {
      for (let vb = 0; vb < 3; vb++) {
        setFn(va, size - 11 + vb, false);
        setFn(size - 11 + vb, va, false);
      }
    }
  }

  let bitIdx = 0;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    const upward = ((size - 1 - col) >> 1) % 2 === 0;
    for (let step = 0; step < size; step++) {
      const r2 = upward ? size - 1 - step : step;
      for (let d = 0; d < 2; d++) {
        const cc2 = col - d;
        if (!isFn[r2][cc2]) mat[r2][cc2] = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
      }
    }
  }

  const applyMask = (maskId: number) => {
    const m = mat.map((row) => row.slice());
    for (let mr = 0; mr < size; mr++) {
      for (let mc = 0; mc < size; mc++) {
        if (isFn[mr][mc]) continue;
        let flip = false;
        if (maskId === 0) flip = (mr + mc) % 2 === 0;
        else if (maskId === 1) flip = mr % 2 === 0;
        else if (maskId === 2) flip = mc % 3 === 0;
        else if (maskId === 3) flip = (mr + mc) % 3 === 0;
        else if (maskId === 4) flip = (Math.floor(mr / 2) + Math.floor(mc / 3)) % 2 === 0;
        else if (maskId === 5) flip = ((mr * mc) % 2 + (mr * mc) % 3) === 0;
        else if (maskId === 6) flip = (((mr * mc) % 2 + (mr * mc) % 3) % 2) === 0;
        else if (maskId === 7) flip = (((mr + mc) % 2 + (mr * mc) % 3) % 2) === 0;
        if (flip) m[mr][mc] ^= 1;
      }
    }
    const eccBits = ecLevel === 'H' ? 2 : 0;
    const fmtData = (eccBits << 3) | maskId;
    let rem = fmtData << 10;
    for (let i = 4; i >= 0; i--) {
      if ((rem >>> (i + 10)) & 1) rem ^= 0x537 << i;
    }
    const fmt = ((fmtData << 10) | rem) ^ 0x5412;
    for (let fi2 = 0; fi2 < 6; fi2++) {
      const b = (fmt >>> (14 - fi2)) & 1;
      m[8][fi2] = b;
      m[size - 1 - fi2][8] = b;
    }
    m[8][7] = (fmt >>> 8) & 1;
    m[size - 7][8] = (fmt >>> 8) & 1;
    m[8][8] = (fmt >>> 7) & 1;
    m[7][8] = (fmt >>> 6) & 1;
    m[8][size - 8] = (fmt >>> 7) & 1;
    m[8][size - 7] = (fmt >>> 6) & 1;
    for (let fi3 = 9; fi3 < 15; fi3++) {
      const b2 = (fmt >>> (14 - fi3)) & 1;
      m[14 - fi3][8] = b2;
      m[8][size - 15 + fi3] = b2;
    }
    m[size - 8][8] = 1;
    if (ver >= 7) {
      let vrem = ver << 12;
      for (let vi = 5; vi >= 0; vi--) {
        if ((vrem >>> (vi + 12)) & 1) vrem ^= 0x1f25 << vi;
      }
      const vinfo = (ver << 12) | vrem;
      for (let vj = 0; vj < 18; vj++) {
        const vb2 = (vinfo >>> vj) & 1;
        m[Math.floor(vj / 3)][size - 11 + (vj % 3)] = vb2;
        m[size - 11 + (vj % 3)][Math.floor(vj / 3)] = vb2;
      }
    }
    return m;
  };

  const penalty = (m: number[][]) => {
    let score = 0;
    for (let pr = 0; pr < size; pr++) {
      let run = 1;
      for (let pc = 1; pc < size; pc++) {
        if (m[pr][pc] === m[pr][pc - 1]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score++;
        } else run = 1;
      }
    }
    for (let pc2 = 0; pc2 < size; pc2++) {
      let run2 = 1;
      for (let pr2 = 1; pr2 < size; pr2++) {
        if (m[pr2][pc2] === m[pr2 - 1][pc2]) {
          run2++;
          if (run2 === 5) score += 3;
          else if (run2 > 5) score++;
        } else run2 = 1;
      }
    }
    for (let qr = 0; qr < size - 1; qr++) {
      for (let qc = 0; qc < size - 1; qc++) {
        const s = m[qr][qc] + m[qr][qc + 1] + m[qr + 1][qc] + m[qr + 1][qc + 1];
        if (s === 0 || s === 4) score += 3;
      }
    }
    return score;
  };

  let best: number[][] | null = null;
  let bestScore = Infinity;
  for (let mid = 0; mid < 8; mid++) {
    const cand = applyMask(mid);
    const sc = penalty(cand);
    if (sc < bestScore) {
      bestScore = sc;
      best = cand;
    }
  }
  return best;
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export type QrCenterIconKind = 'link' | 'location';

export interface QrCenterBadgeOptions {
  icon?: QrCenterIconKind;
  subLabel?: string;
}

function drawQrCenterLinkIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number
): void {
  const lw = Math.max(2, Math.round(size * 0.145));
  const rw = size * 0.48;
  const rh = size * 0.30;
  const rr = rh / 2;
  const offset = size * 0.21;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI / 4);
  ctx.lineWidth = lw;
  ctx.strokeStyle = '#0369a1';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Left link loop
  traceRoundedRect(ctx, -offset - rw / 2, -rh / 2, rw, rh, rr);
  ctx.stroke();

  // Subtle gap separator & right link loop
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-offset * 0.3, -rh * 0.65, offset * 0.6, rh * 1.3);

  traceRoundedRect(ctx, offset - rw / 2, -rh / 2, rw, rh, rr);
  ctx.stroke();

  // Center bridge bar joining the two links
  ctx.beginPath();
  ctx.moveTo(-size * 0.16, 0);
  ctx.lineTo(size * 0.16, 0);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(2, lw * 0.9);
  ctx.stroke();

  ctx.restore();
}

function drawQrCenterLocationIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number
): void {
  const ph = size * 0.94;
  const pr = size * 0.31;
  const py = cy - ph * 0.14;
  const tipY = cy + ph * 0.47;
  const theta = Math.PI * 0.18;
  const lx = cx - pr * Math.cos(theta);
  const ry = py + pr * Math.sin(theta);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, py, pr, Math.PI - theta, theta, false);
  ctx.quadraticCurveTo(cx + pr * 0.9, py + ph * 0.28, cx, tipY);
  ctx.quadraticCurveTo(cx - pr * 0.9, py + ph * 0.28, lx, ry);
  ctx.closePath();
  ctx.fillStyle = '#dc2626';
  ctx.fill();

  // Subtle dark outline for high contrast at small print sizes
  ctx.lineWidth = Math.max(1.2, size * 0.055);
  ctx.strokeStyle = '#7f1d1d';
  ctx.stroke();

  // Inner white dot
  ctx.beginPath();
  ctx.arc(cx, py, Math.max(2, pr * 0.4), 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.restore();
}

export function generateQrPngDataUrl(
  text: string,
  pxSize = 240,
  centerBadge: string | QrCenterBadgeOptions = ''
): string {
  if (typeof document === 'undefined') return '';
  try {
    const clean = String(text || '').trim();
    if (!clean) return '';

    const icon: QrCenterIconKind | undefined =
      typeof centerBadge === 'object' && centerBadge ? centerBadge.icon : undefined;
    const label =
      typeof centerBadge === 'string'
        ? centerBadge.trim()
        : String(centerBadge?.subLabel || '').trim();
    const hasBadge = Boolean(icon || label);

    const ecLevel: 'M' | 'H' = hasBadge ? 'H' : 'M';
    const mat = createQrMatrix(clean, ecLevel);
    if (!mat || !mat.length) return '';
    const n = mat.length;
    const margin = 4;
    const totalMod = n + margin * 2;
    const targetPx = hasBadge ? Math.max(320, pxSize) : pxSize;
    const scale = Math.max(hasBadge ? 3 : 2, Math.floor(targetPx / totalMod));
    const canvas = document.createElement('canvas');
    canvas.width = totalMod * scale;
    canvas.height = totalMod * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c]) {
          ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
        }
      }
    }

    if (hasBadge) {
      const innerPx = n * scale;
      const boxW = icon
        ? Math.max(Math.round(innerPx * 0.24), Math.round(scale * 9))
        : Math.max(Math.round(innerPx * 0.25), Math.round(scale * 9));
      const boxH = icon
        ? label
          ? Math.max(Math.round(innerPx * 0.25), Math.round(scale * 9.5))
          : boxW
        : Math.max(Math.round(innerPx * 0.16), Math.round(scale * 5.5));
      const bx = (canvas.width - boxW) / 2;
      const by = (canvas.height - boxH) / 2;
      const radius = icon
        ? Math.max(5, Math.round(Math.min(boxW, boxH) * 0.24))
        : Math.max(4, Math.round(boxH * 0.28));
      const halo = Math.max(2, Math.round(scale * 0.7));

      ctx.fillStyle = '#ffffff';
      traceRoundedRect(ctx, bx - halo, by - halo, boxW + halo * 2, boxH + halo * 2, radius + halo);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(2, Math.round(scale * 0.42));
      traceRoundedRect(ctx, bx, by, boxW, boxH, radius);
      ctx.fill();
      ctx.stroke();

      const cx = canvas.width / 2;
      if (icon) {
        const iconCy = label ? by + boxH * 0.38 : canvas.height / 2;
        const iconSize = label
          ? Math.min(boxW * 0.56, boxH * 0.48)
          : Math.min(boxW, boxH) * 0.62;
        if (icon === 'link') {
          drawQrCenterLinkIcon(ctx, cx, iconCy, iconSize);
        } else if (icon === 'location') {
          drawQrCenterLocationIcon(ctx, cx, iconCy, iconSize);
        }
        if (label) {
          const subFont = Math.max(8, Math.round(boxH * 0.25));
          const activeQrLang = getSavedLanguage();
          const qrFont =
            activeQrLang === 'ckb' || activeQrLang === 'kmr'
              ? "'Segoe UI', sans-serif"
              : "'Cairo', 'IBM Plex Mono', system-ui, sans-serif";
          ctx.fillStyle = '#0f172a';
          ctx.font = `900 ${subFont}px ${qrFont}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, cx, by + boxH * 0.8, boxW - 6);
        }
      } else if (label) {
        const fontSize = Math.max(11, Math.round(boxH * 0.62));
        const activeQrLang = getSavedLanguage();
        const qrFont =
          activeQrLang === 'ckb' || activeQrLang === 'kmr'
            ? "'Segoe UI', sans-serif"
            : "'Cairo', 'IBM Plex Mono', system-ui, sans-serif";
        ctx.fillStyle = '#0f172a';
        ctx.font = `900 ${fontSize}px ${qrFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx, canvas.height / 2 + 1, boxW - 6);
      }
    }

    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

export function extractFriendlyErrorMessage(err: unknown, fallback?: string): string {
  const lang = getSavedLanguage();
  const t = TRANSLATIONS[lang];
  const fb = fallback ? translateBackendMessage(fallback, lang) : t.errGenericOp;
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (!raw) return fb;
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string };
    if (parsed && parsed.operationType) {
      const inner = String(parsed.error || '');
      if (inner.includes('Missing or insufficient permissions') || inner.includes('permission-denied')) {
        return t.errDbPermission;
      }
      if (inner.includes('Quota exceeded')) {
        return t.errDbQuota;
      }
      return fb;
    }
  } catch {
    // not JSON
  }
  if (raw.includes('auth/popup-blocked')) {
    return t.errPopupBlocked;
  }
  if (raw.includes('auth/popup-closed-by-user') || raw.includes('auth/cancelled-popup-request')) {
    return t.errPopupClosed;
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return t.errUnauthorizedDomain;
  }
  if (raw.includes('auth/network-request-failed')) {
    return t.errNetworkFailed;
  }
  return translateBackendMessage(raw, lang);
}

export function fileToBase64(
  file: File,
  options: { maxDim?: number; maxChars?: number } = {}
): Promise<string> {
  const maxDim = options.maxDim ?? 860;
  const maxChars = options.maxChars ?? 220000;

  const encodeCanvasSource = (
    source: CanvasImageSource,
    w: number,
    h: number,
    fallback: string
  ): string => {
    try {
      if (!w || !h) return fallback;

      const scale = Math.min(1, maxDim / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return fallback;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(source, 0, 0, targetW, targetH);

      // Keep crisp PNG only for small icons/QR codes
      if (file.type === 'image/png' && targetW <= 400 && targetH <= 400) {
        const pngUrl = canvas.toDataURL('image/png');
        if (pngUrl.length <= Math.min(maxChars, 140000)) {
          return pngUrl;
        }
      }

      // Prefer WebP (30-50% smaller than JPEG) with automatic JPEG fallback
      const encodeBest = (cv: HTMLCanvasElement, q: number): string => {
        const webp = cv.toDataURL('image/webp', q);
        if (webp.startsWith('data:image/webp')) {
          return webp;
        }
        return cv.toDataURL('image/jpeg', q);
      };

      let quality = 0.76;
      let out = encodeBest(canvas, quality);
      while (out.length > maxChars && quality > 0.36) {
        quality -= 0.1;
        out = encodeBest(canvas, quality);
      }

      if (out.length > maxChars) {
        // Downscale once more if still large
        const smallerCanvas = document.createElement('canvas');
        smallerCanvas.width = Math.max(1, Math.round(targetW * 0.68));
        smallerCanvas.height = Math.max(1, Math.round(targetH * 0.68));
        const sctx = smallerCanvas.getContext('2d');
        if (sctx) {
          sctx.imageSmoothingEnabled = true;
          sctx.imageSmoothingQuality = 'high';
          sctx.fillStyle = '#ffffff';
          sctx.fillRect(0, 0, smallerCanvas.width, smallerCanvas.height);
          sctx.drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
          out = encodeBest(smallerCanvas, 0.62);
        }
      }

      return out;
    } catch {
      return fallback;
    }
  };

  const readViaFileReader = (): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const rawDataUrl = String(reader.result || '');
        if (!file.type.startsWith('image/')) {
          resolve(rawDataUrl);
          return;
        }

        const img = new Image();
        img.onerror = () => resolve(rawDataUrl);
        img.onload = () => {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          resolve(encodeCanvasSource(img, w, h, rawDataUrl));
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });

  if (
    file.type.startsWith('image/') &&
    typeof createImageBitmap === 'function'
  ) {
    return createImageBitmap(file, { imageOrientation: 'from-image' })
      .then((bitmap) => {
        try {
          const out = encodeCanvasSource(bitmap, bitmap.width, bitmap.height, '');
          if (out) return out;
        } finally {
          bitmap.close?.();
        }
        return readViaFileReader();
      })
      .catch(() => readViaFileReader());
  }

  return readViaFileReader();
}

export const SoundFX = (() => {
  let ctx: AudioContext | null = null;
  function getCtx() {
    if (typeof window === 'undefined') return null;
    if (!ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }
    return ctx;
  }

  return {
    playMessage() {
      const audioCtx = getCtx();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.07, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    },
    playOperation() {
      const audioCtx = getCtx();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      [523.25, 783.99].forEach((freq, idx) => {
        const start = now + idx * 0.075;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.08, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.15);
      });
    },
  };
})();

async function waitForDocumentFonts(timeoutMs = 800): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.race([
      document.fonts.ready.then(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  } catch {
    // ignore font readiness errors
  }
}

function loadImageForCanvas(src: string, timeoutMs = 1500): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined' || !src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const done = (res: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    if (/^https?:\/\//i.test(src) && typeof window !== 'undefined' && !src.startsWith(window.location.origin)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => done(img.naturalWidth > 0 ? img : null);
    img.onerror = () => done(null);
    img.src = src;
  });
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const clean = String(text ?? '').trim() || '-';
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (ctx.measureText(word).width <= maxWidth) {
          current = word;
        } else {
          // Break oversized token safely
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : ['-'];
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export interface StructuredReceiptPngOptions {
  brand: HotelBrandInfo;
  title: string;
  serial?: string;
  subtitle?: string;
  rows: Array<{ label: string; value: string }>;
  footerText?: string;
  lang?: import('./i18n').AppLanguage;
  showHeaderQrs?: boolean;
}

export async function renderStructuredReceiptToPngBlob(
  opts: StructuredReceiptPngOptions
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  await waitForDocumentFonts(800);

  const logoSrc = getEffectiveLogoSrc(opts.brand);
  const webUrl = String(opts.brand?.appWebUrl || '').trim();
  const barcodeSrc = opts.showHeaderQrs
    ? (webUrl && isSafeHttpUrl(webUrl)
        ? generateQrPngDataUrl(webUrl, 320, { icon: 'link' })
        : '') || String(opts.brand?.hotelBarcode || '').trim()
    : '';
  const mapUrl = String(opts.brand?.hotelMapUrl || '').trim();
  const locationQrSrc = opts.showHeaderQrs
    ? (mapUrl && isSafeHttpUrl(mapUrl)
        ? generateQrPngDataUrl(mapUrl, 240, { icon: 'location' })
        : '') || String(opts.brand?.hotelLocationQr || '').trim()
    : '';

  const [logoImg, programImg, barcodeImg, locationQrImg] = await Promise.all([
    loadImageForCanvas(logoSrc, 1500),
    loadImageForCanvas(PROGRAM_ICON_URL, 1500),
    barcodeSrc ? loadImageForCanvas(barcodeSrc, 1500) : Promise.resolve(null),
    locationQrSrc ? loadImageForCanvas(locationQrSrc, 1500) : Promise.resolve(null),
  ]);

  const useSideQrs = Boolean(opts.showHeaderQrs);
  const WIDTH = useSideQrs ? 560 : 520;
  const SCALE = 2;
  const PAD = useSideQrs ? 24 : 28;
  const INNER_W = WIDTH - PAD * 2;
  const QR_COL_W = 84;
  const QR_BOX_SIZE = 74;
  const QR_GAP = 10;
  const CENTER_W = useSideQrs ? INNER_W - (QR_COL_W + QR_GAP) * 2 : INNER_W;
  const LABEL_MAX_W = useSideQrs ? 190 : 178;
  const VALUE_MAX_W = useSideQrs ? 290 : 256;
  const ROW_LINE_H = 22;
  const ROW_PAD_Y = 10;

  const canvas = document.createElement('canvas');
  const measureCtx = canvas.getContext('2d');
  if (!measureCtx) return null;

  const lang = opts.lang || getSavedLanguage();
  const isKurdish = lang === 'ckb' || lang === 'kmr';
  const fontCairo = isKurdish
    ? '"Segoe UI", sans-serif'
    : '"Cairo", system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  const fontMono = isKurdish
    ? '"Segoe UI", sans-serif'
    : '"IBM Plex Mono", "Cairo", monospace';
  const meta = getLanguageMeta(lang);
  const dict = TRANSLATIONS[lang];

  const hotelName = String(opts.brand?.hotelName || dict.defaultBrandTitle).trim();
  const hotelAddress = useSideQrs ? String(opts.brand?.hotelAddress || '').trim() : '';
  const hotelPhones = useSideQrs ? collectHotelUniquePhones(opts.brand) : [];
  const hotelEmail = useSideQrs ? String(opts.brand?.hotelEmail || '').trim() : '';
  const titleText = String(opts.title || '').trim();
  const serialText = opts.serial ? `${dict.printRefPrefix} ${opts.serial}` : '';
  const subtitleText = String(opts.subtitle || '').trim();
  const footerText = String(opts.footerText || '').trim();

  // Compute header height
  let centerY = 22;
  let logoDrawW = 0;
  let logoDrawH = 0;
  if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
    const maxLogoH = useSideQrs ? 52 : 64;
    const maxLogoW = useSideQrs ? 140 : 160;
    const ratio = Math.min(maxLogoW / logoImg.naturalWidth, maxLogoH / logoImg.naturalHeight);
    logoDrawW = Math.round(logoImg.naturalWidth * ratio);
    logoDrawH = Math.round(logoImg.naturalHeight * ratio);
    centerY += logoDrawH + 8;
  }

  measureCtx.font = `800 ${useSideQrs ? 17 : 18}px ${fontCairo}`;
  const hotelLines = wrapCanvasText(measureCtx, hotelName, CENTER_W);
  centerY += hotelLines.length * (useSideQrs ? 24 : 26) + 2;

  let addressLines: string[] = [];
  if (hotelAddress) {
    measureCtx.font = `600 11px ${fontCairo}`;
    addressLines = wrapCanvasText(measureCtx, hotelAddress, CENTER_W);
    centerY += addressLines.length * 16 + 2;
  }

  let phonesLine = '';
  if (hotelPhones.length > 0) {
    phonesLine = hotelPhones.join('  •  ');
    centerY += 17;
  }

  if (hotelEmail) {
    centerY += 16;
  }

  measureCtx.font = `800 15px ${fontCairo}`;
  const titleLines = wrapCanvasText(measureCtx, titleText, CENTER_W);
  centerY += titleLines.length * 22 + 2;

  let subtitleLines: string[] = [];
  if (subtitleText) {
    measureCtx.font = `600 12px ${fontCairo}`;
    subtitleLines = wrapCanvasText(measureCtx, subtitleText, CENTER_W);
    centerY += subtitleLines.length * 18 + 2;
  }

  if (serialText) {
    centerY += 20;
  }

  let websiteLabelLines: string[] = [];
  let locationLabelLines: string[] = [];
  let qrColBottomY = 22;
  if (useSideQrs) {
    measureCtx.font = `700 9.5px ${fontCairo}`;
    if (barcodeImg) {
      websiteLabelLines = wrapCanvasText(measureCtx, dict.printWebsiteContact, QR_COL_W);
      qrColBottomY = Math.max(
        qrColBottomY,
        22 + QR_BOX_SIZE + 5 + websiteLabelLines.length * 13
      );
    }
    if (locationQrImg) {
      locationLabelLines = wrapCanvasText(measureCtx, dict.printLocationLabel, QR_COL_W);
      qrColBottomY = Math.max(
        qrColBottomY,
        22 + QR_BOX_SIZE + 5 + locationLabelLines.length * 13
      );
    }
  }

  let y = Math.max(centerY, qrColBottomY);
  y += 10; // space before header divider
  const headerDividerY = y;
  y += 10; // space after header divider

  // Measure rows
  const measuredRows = opts.rows.map((r) => {
    measureCtx.font = `700 13px ${fontCairo}`;
    const lLines = wrapCanvasText(measureCtx, r.label, LABEL_MAX_W);
    measureCtx.font = `800 13.5px ${fontCairo}`;
    const vLines = wrapCanvasText(measureCtx, r.value || '-', VALUE_MAX_W);
    const lineCount = Math.max(lLines.length, vLines.length);
    const height = lineCount * ROW_LINE_H + ROW_PAD_Y * 2;
    return { lLines, vLines, height };
  });

  for (const mr of measuredRows) {
    y += mr.height;
  }

  y += 10; // space before footer divider
  const footerDividerY = y;
  y += 14;

  let footerLines: string[] = [];
  if (footerText) {
    measureCtx.font = `600 11.5px ${fontCairo}`;
    footerLines = wrapCanvasText(measureCtx, footerText, INNER_W);
    y += footerLines.length * 18 + 6;
  }

  if (programImg) {
    y += 30 + 14;
  }

  const TOTAL_HEIGHT = Math.max(260, Math.ceil(y + 18));

  canvas.width = WIDTH * SCALE;
  canvas.height = TOTAL_HEIGHT * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.direction = meta.dir;
  ctx.textBaseline = 'middle';

  // Full white background (for PNG transparency safety)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, WIDTH, TOTAL_HEIGHT);

  // Outer card border
  drawRoundedRectPath(ctx, 4, 4, WIDTH - 8, TOTAL_HEIGHT - 8, 16);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1e1b4b';
  ctx.stroke();

  // Draw flanking Website QR (start side) & Location QR (end side) when requested
  if (useSideQrs) {
    const startColX = meta.dir === 'rtl' ? WIDTH - PAD - QR_COL_W : PAD;
    const endColX = meta.dir === 'rtl' ? PAD : WIDTH - PAD - QR_COL_W;
    const drawSideQr = (
      img: HTMLImageElement | null,
      colX: number,
      captionLines: string[]
    ) => {
      if (!img || img.naturalWidth <= 0) return;
      const boxX = colX + (QR_COL_W - QR_BOX_SIZE) / 2;
      const boxY = 22;
      drawRoundedRectPath(ctx, boxX, boxY, QR_BOX_SIZE, QR_BOX_SIZE, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#cbd5e1';
      ctx.stroke();

      const inset = 4;
      ctx.drawImage(img, boxX + inset, boxY + inset, QR_BOX_SIZE - inset * 2, QR_BOX_SIZE - inset * 2);

      if (captionLines.length > 0) {
        ctx.textAlign = 'center';
        ctx.font = `700 9.5px ${fontCairo}`;
        ctx.fillStyle = '#475569';
        let cy = boxY + QR_BOX_SIZE + 10;
        for (const cl of captionLines) {
          ctx.fillText(cl, colX + QR_COL_W / 2, cy);
          cy += 13;
        }
      }
    };

    drawSideQr(barcodeImg, startColX, websiteLabelLines);
    drawSideQr(locationQrImg, endColX, locationLabelLines);
  }

  // Draw center header
  let curY = 22;
  if (logoImg && logoDrawW > 0 && logoDrawH > 0) {
    const lx = (WIDTH - logoDrawW) / 2;
    ctx.save();
    drawRoundedRectPath(ctx, lx, curY, logoDrawW, logoDrawH, 10);
    ctx.clip();
    ctx.drawImage(logoImg, lx, curY, logoDrawW, logoDrawH);
    ctx.restore();
    curY += logoDrawH + 8;
  }

  ctx.textAlign = 'center';
  ctx.font = `800 ${useSideQrs ? 17 : 18}px ${fontCairo}`;
  ctx.fillStyle = '#0f172a';
  const hotelLineH = useSideQrs ? 24 : 26;
  for (const line of hotelLines) {
    ctx.fillText(line, WIDTH / 2, curY + hotelLineH / 2);
    curY += hotelLineH;
  }
  curY += 2;

  if (addressLines.length > 0) {
    ctx.font = `600 11px ${fontCairo}`;
    ctx.fillStyle = '#475569';
    for (const line of addressLines) {
      ctx.fillText(line, WIDTH / 2, curY + 8);
      curY += 16;
    }
    curY += 2;
  }

  if (phonesLine) {
    ctx.save();
    ctx.direction = 'ltr';
    ctx.font = `700 10.5px ${fontMono}`;
    ctx.fillStyle = '#1e293b';
    ctx.fillText(phonesLine, WIDTH / 2, curY + 8, CENTER_W);
    ctx.restore();
    curY += 17;
  }

  if (hotelEmail) {
    ctx.save();
    ctx.direction = 'ltr';
    ctx.font = `600 10.5px ${fontMono}`;
    ctx.fillStyle = '#475569';
    ctx.fillText(hotelEmail, WIDTH / 2, curY + 7, CENTER_W);
    ctx.restore();
    curY += 16;
  }

  ctx.font = `800 15px ${fontCairo}`;
  ctx.fillStyle = '#1e1b4b';
  for (const line of titleLines) {
    ctx.fillText(line, WIDTH / 2, curY + 11);
    curY += 22;
  }
  curY += 2;

  if (subtitleLines.length > 0) {
    ctx.font = `600 12px ${fontCairo}`;
    ctx.fillStyle = '#475569';
    for (const line of subtitleLines) {
      ctx.fillText(line, WIDTH / 2, curY + 9);
      curY += 18;
    }
    curY += 2;
  }

  if (serialText) {
    ctx.font = `700 12px ${fontMono}`;
    ctx.fillStyle = '#334155';
    ctx.fillText(serialText, WIDTH / 2, curY + 10);
  }

  // Header solid divider
  ctx.beginPath();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.moveTo(PAD, headerDividerY);
  ctx.lineTo(WIDTH - PAD, headerDividerY);
  ctx.stroke();

  // Draw rows
  let rowTop = headerDividerY + 10;
  measuredRows.forEach((mr, idx) => {
    const startTextY = rowTop + ROW_PAD_Y + ROW_LINE_H / 2;

    if (meta.dir === 'ltr') {
      // Left side (Label)
      ctx.textAlign = 'left';
      ctx.font = `700 13px ${fontCairo}`;
      ctx.fillStyle = '#475569';
      mr.lLines.forEach((line, li) => {
        ctx.fillText(line, PAD, startTextY + li * ROW_LINE_H);
      });

      // Right side (Value)
      ctx.textAlign = 'right';
      ctx.font = `800 13.5px ${fontCairo}`;
      ctx.fillStyle = '#0f172a';
      mr.vLines.forEach((line, vi) => {
        ctx.fillText(line, WIDTH - PAD, startTextY + vi * ROW_LINE_H);
      });
    } else {
      // Right side (Label)
      ctx.textAlign = 'right';
      ctx.font = `700 13px ${fontCairo}`;
      ctx.fillStyle = '#475569';
      mr.lLines.forEach((line, li) => {
        ctx.fillText(line, WIDTH - PAD, startTextY + li * ROW_LINE_H);
      });

      // Left side (Value)
      ctx.textAlign = 'left';
      ctx.font = `800 13.5px ${fontCairo}`;
      ctx.fillStyle = '#0f172a';
      mr.vLines.forEach((line, vi) => {
        ctx.fillText(line, PAD, startTextY + vi * ROW_LINE_H);
      });
    }

    rowTop += mr.height;

    if (idx < measuredRows.length - 1) {
      ctx.beginPath();
      ctx.setLineDash([2, 4]);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.moveTo(PAD, rowTop);
      ctx.lineTo(WIDTH - PAD, rowTop);
      ctx.stroke();
    }
  });

  // Footer divider
  ctx.beginPath();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.moveTo(PAD, footerDividerY);
  ctx.lineTo(WIDTH - PAD, footerDividerY);
  ctx.stroke();

  let footY = footerDividerY + 14;
  if (footerLines.length > 0) {
    ctx.textAlign = 'center';
    ctx.font = `600 11.5px ${fontCairo}`;
    ctx.fillStyle = '#64748b';
    for (const line of footerLines) {
      ctx.fillText(line, WIDTH / 2, footY + 9);
      footY += 18;
    }
    footY += 6;
  }

  if (programImg) {
    const iconSize = 28;
    const ix = (WIDTH - iconSize) / 2;
    ctx.save();
    drawRoundedRectPath(ctx, ix, footY, iconSize, iconSize, 7);
    ctx.clip();
    ctx.drawImage(programImg, ix, footY, iconSize, iconSize);
    ctx.restore();
    ctx.save();
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.font = `700 8px ${fontMono}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText(PROGRAM_SUPPORT_PHONE_DISPLAY, WIDTH / 2, footY + iconSize + 7);
    ctx.restore();
  }

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1);
  });
}

export interface TableReportPngOptions {
  brand: HotelBrandInfo;
  title: string;
  subtitle?: string;
  lang?: import('./i18n').AppLanguage;
  logoOnly?: boolean;
  headers: string[];
  rows: string[][];
  footerRow?: string[];
  summaryBoxes?: Array<{ label: string; value: string }>;
}

export async function renderTableReportToPngBlob(
  opts: TableReportPngOptions
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  await waitForDocumentFonts(800);

  const logoSrc = getEffectiveLogoSrc(opts.brand);
  const [logoImg, programImg] = await Promise.all([
    loadImageForCanvas(logoSrc, 1500),
    loadImageForCanvas(PROGRAM_ICON_URL, 1500),
  ]);

  const WIDTH = 780;
  const SCALE = 2;
  const PAD = 28;
  const INNER_W = WIDTH - PAD * 2;
  const lang = opts.lang || getSavedLanguage();
  const isKurdish = lang === 'ckb' || lang === 'kmr';
  const fontCairo = isKurdish
    ? '"Segoe UI", sans-serif'
    : '"Cairo", system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  const meta = getLanguageMeta(lang);
  const dict = TRANSLATIONS[lang];

  const canvas = document.createElement('canvas');
  const measureCtx = canvas.getContext('2d');
  if (!measureCtx) return null;

  const titleText = String(opts.title || '').trim();
  const subtitleText = String(opts.subtitle || '').trim();

  let y = 24;
  let logoDrawW = 0;
  let logoDrawH = 0;
  if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
    const ratio = Math.min(150 / logoImg.naturalWidth, 58 / logoImg.naturalHeight);
    logoDrawW = Math.round(logoImg.naturalWidth * ratio);
    logoDrawH = Math.round(logoImg.naturalHeight * ratio);
    y += logoDrawH + 10;
  }

  let titleLines: string[] = [];
  if (titleText) {
    measureCtx.font = `800 17px ${fontCairo}`;
    titleLines = wrapCanvasText(measureCtx, titleText, INNER_W);
    y += titleLines.length * 24 + 4;
  }

  let subtitleLines: string[] = [];
  if (subtitleText) {
    measureCtx.font = `600 12.5px ${fontCairo}`;
    subtitleLines = wrapCanvasText(measureCtx, subtitleText, INNER_W);
    y += subtitleLines.length * 18 + 4;
  }

  y += 10;
  const headerDividerY = y;
  y += 16;

  const summaryBoxes = opts.summaryBoxes || [];
  if (summaryBoxes.length > 0) {
    y += 58;
  }

  const colCount = Math.max(1, opts.headers.length);
  const ROW_H = 36;
  const HEADER_H = 38;
  const tableHeight =
    HEADER_H + opts.rows.length * ROW_H + (opts.footerRow ? ROW_H : 0);
  y += tableHeight + 18;

  const footerDividerY = y;
  y += 14;
  if (programImg) {
    y += 42;
  }
  const TOTAL_HEIGHT = Math.max(260, Math.ceil(y + 18));

  canvas.width = WIDTH * SCALE;
  canvas.height = TOTAL_HEIGHT * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.direction = meta.dir;
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, WIDTH, TOTAL_HEIGHT);

  drawRoundedRectPath(ctx, 4, 4, WIDTH - 8, TOTAL_HEIGHT - 8, 16);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1e1b4b';
  ctx.stroke();

  let curY = 24;
  if (logoImg && logoDrawW > 0 && logoDrawH > 0) {
    const lx = (WIDTH - logoDrawW) / 2;
    ctx.save();
    drawRoundedRectPath(ctx, lx, curY, logoDrawW, logoDrawH, 10);
    ctx.clip();
    ctx.drawImage(logoImg, lx, curY, logoDrawW, logoDrawH);
    ctx.restore();
    curY += logoDrawH + 10;
  }

  ctx.textAlign = 'center';
  if (titleLines.length > 0) {
    ctx.font = `800 17px ${fontCairo}`;
    ctx.fillStyle = '#0f172a';
    for (const line of titleLines) {
      ctx.fillText(line, WIDTH / 2, curY + 12);
      curY += 24;
    }
    curY += 4;
  }

  if (subtitleLines.length > 0) {
    ctx.font = `600 12.5px ${fontCairo}`;
    ctx.fillStyle = '#475569';
    for (const line of subtitleLines) {
      ctx.fillText(line, WIDTH / 2, curY + 9);
      curY += 18;
    }
  }

  ctx.beginPath();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.moveTo(PAD, headerDividerY);
  ctx.lineTo(WIDTH - PAD, headerDividerY);
  ctx.stroke();

  let bodyY = headerDividerY + 16;

  if (summaryBoxes.length > 0) {
    const gap = 8;
    const boxW = (INNER_W - gap * (summaryBoxes.length - 1)) / summaryBoxes.length;
    summaryBoxes.forEach((box, idx) => {
      const visualIdx = meta.dir === 'rtl' ? summaryBoxes.length - 1 - idx : idx;
      const bx = PAD + visualIdx * (boxW + gap);
      drawRoundedRectPath(ctx, bx, bodyY, boxW, 46, 8);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#cbd5e1';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = `700 10.5px ${fontCairo}`;
      ctx.fillStyle = '#475569';
      ctx.fillText(box.label, bx + boxW / 2, bodyY + 15, boxW - 8);
      ctx.font = `800 11.5px ${fontCairo}`;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(box.value, bx + boxW / 2, bodyY + 33, boxW - 8);
    });
    bodyY += 58;
  }

  const colW = INNER_W / colCount;
  const drawTableRow = (
    cells: string[],
    rowY: number,
    rowH: number,
    bg: string,
    textColor: string,
    borderColor: string,
    bold: boolean
  ) => {
    ctx.fillStyle = bg;
    ctx.fillRect(PAD, rowY, INNER_W, rowH);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(PAD, rowY, INNER_W, rowH);

    cells.forEach((cell, cIdx) => {
      const visualIdx = meta.dir === 'rtl' ? colCount - 1 - cIdx : cIdx;
      const cx = PAD + visualIdx * colW;
      if (visualIdx > 0) {
        ctx.beginPath();
        ctx.moveTo(cx, rowY);
        ctx.lineTo(cx, rowY + rowH);
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.font = `${bold ? 800 : 600} 12.5px ${fontCairo}`;
      ctx.fillStyle = textColor;
      ctx.fillText(String(cell ?? '-'), cx + colW / 2, rowY + rowH / 2, colW - 12);
    });
  };

  drawTableRow(opts.headers, bodyY, HEADER_H, '#0f172a', '#ffffff', '#0f172a', true);
  bodyY += HEADER_H;

  if (opts.rows.length === 0) {
    drawTableRow(
      [dict.adminNoEmployees || '-', '', ''].slice(0, colCount),
      bodyY,
      ROW_H,
      '#ffffff',
      '#64748b',
      '#cbd5e1',
      false
    );
    bodyY += ROW_H;
  } else {
    opts.rows.forEach((r, idx) => {
      drawTableRow(
        r,
        bodyY,
        ROW_H,
        idx % 2 === 0 ? '#ffffff' : '#f8fafc',
        '#0f172a',
        '#cbd5e1',
        idx === 0 ? false : false
      );
      bodyY += ROW_H;
    });
  }

  if (opts.footerRow) {
    drawTableRow(opts.footerRow, bodyY, ROW_H, '#e2e8f0', '#0f172a', '#94a3b8', true);
  }

  ctx.beginPath();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.moveTo(PAD, footerDividerY);
  ctx.lineTo(WIDTH - PAD, footerDividerY);
  ctx.stroke();

  if (programImg) {
    const iconSize = 28;
    const ix = (WIDTH - iconSize) / 2;
    const iy = footerDividerY + 12;
    ctx.save();
    drawRoundedRectPath(ctx, ix, iy, iconSize, iconSize, 7);
    ctx.clip();
    ctx.drawImage(programImg, ix, iy, iconSize, iconSize);
    ctx.restore();
    ctx.save();
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.font = `700 8px ${isKurdish ? '"Segoe UI", sans-serif' : '"IBM Plex Mono", "Cairo", monospace'}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText(PROGRAM_SUPPORT_PHONE_DISPLAY, WIDTH / 2, iy + iconSize + 7);
    ctx.restore();
  }

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1);
  });
}

async function inlineImagesForCapture(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  if (imgs.length === 0) return;

  const fallbackImg = await loadImageForCanvas(PROGRAM_ICON_URL, 1500);
  let fallbackDataUrl = '';
  if (fallbackImg && fallbackImg.naturalWidth > 0) {
    try {
      const c = document.createElement('canvas');
      c.width = fallbackImg.naturalWidth;
      c.height = fallbackImg.naturalHeight;
      const cx = c.getContext('2d');
      if (cx) {
        cx.drawImage(fallbackImg, 0, 0);
        fallbackDataUrl = c.toDataURL('image/png');
      }
    } catch {
      fallbackDataUrl = '';
    }
  }

  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute('src') || '';
      if (!src || src.startsWith('data:')) return;
      const loaded = await loadImageForCanvas(src, 1500);
      if (loaded && loaded.naturalWidth > 0) {
        try {
          const c = document.createElement('canvas');
          c.width = loaded.naturalWidth;
          c.height = loaded.naturalHeight;
          const cx = c.getContext('2d');
          if (cx) {
            cx.drawImage(loaded, 0, 0);
            img.src = c.toDataURL('image/png');
            return;
          }
        } catch {
          // fall through to fallback
        }
      }
      if (fallbackDataUrl) {
        img.src = fallbackDataUrl;
      } else {
        img.style.display = 'none';
      }
    })
  );
}

async function shareOrDownloadPngBlob(
  blob: Blob | null,
  fileName: string,
  whatsappPhone?: string
): Promise<boolean> {
  if (!blob) return false;

  const waDigits = whatsappPhone ? formatWhatsappPhone(whatsappPhone) : '';
  const waUrl = waDigits ? `https://wa.me/${waDigits}` : 'https://wa.me/';

  let file: File | null = null;
  if (typeof File !== 'undefined') {
    try {
      file = new File([blob], fileName, { type: 'image/png' });
    } catch {
      file = null;
    }
  }

  if (
    file &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    (!navigator.canShare || navigator.canShare({ files: [file] }))
  ) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return true;
    } catch {
      // fall through to download + WhatsApp
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);

  const anchor = document.createElement('a');
  anchor.href = waUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return true;
}

export async function captureStructuredReceiptToPngAndShare(
  opts: StructuredReceiptPngOptions & { fileName: string; whatsappPhone?: string }
): Promise<boolean> {
  const blob = await renderStructuredReceiptToPngBlob(opts);
  return shareOrDownloadPngBlob(blob, opts.fileName, opts.whatsappPhone);
}

export async function captureElementToPngAndShare(
  el: HTMLElement | null,
  fileName: string,
  whatsappPhone?: string,
  fallbackTable?: TableReportPngOptions
): Promise<boolean> {
  let blob: Blob | null = null;
  if (el && typeof document !== 'undefined') {
    await waitForDocumentFonts(800);
    const clone = el.cloneNode(true) as HTMLElement;
    const width = el.offsetWidth || 780;
    const host = document.createElement('div');
    host.style.cssText =
      `position:fixed;left:0;top:0;width:${width}px;height:0;overflow:hidden;pointer-events:none;z-index:-1;`;
    clone.style.margin = '0';
    clone.style.width = `${width}px`;
    host.appendChild(clone);
    document.body.appendChild(host);

    try {
      await inlineImagesForCapture(clone);
      const captureOpts = {
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        cacheBust: false,
        style: {
          letterSpacing: '0px',
          margin: '0',
          opacity: '1',
          visibility: 'visible',
        },
      };
      try {
        const { toBlob } = await import('html-to-image');
        try {
          blob = await toBlob(clone, captureOpts);
        } catch {
          blob = await toBlob(clone, { ...captureOpts, skipFonts: true });
        }
      } catch {
        blob = null;
      }
    } finally {
      if (host.parentNode) {
        host.parentNode.removeChild(host);
      }
    }
  }

  if ((!blob || blob.size < 512) && fallbackTable) {
    blob = await renderTableReportToPngBlob(fallbackTable);
  }

  return shareOrDownloadPngBlob(blob, fileName, whatsappPhone);
}

export const FLOOR_PRESETS = ['G', 'M', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'VIP'] as const;

export function normalizeFloorValue(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 20);
}

export function compareFloors(a: string, b: string): number {
  const norm = (val: string) => normalizeFloorValue(val).toUpperCase();
  const na = norm(a);
  const nb = norm(b);
  if (na === nb) return 0;
  if (!na) return 1;
  if (!nb) return -1;
  const rank = (v: string): number => {
    if (v === 'G' || v === 'الأرضي') return -2;
    if (v === 'M' || v === 'الميزانين') return -1;
    if (/^\d+$/.test(v)) return parseInt(v, 10);
    return 10000;
  };
  const ra = rank(na);
  const rb = rank(nb);
  if (ra !== rb) return ra - rb;
  return na.localeCompare(nb, 'ar', { numeric: true });
}

export function formatFloorLabel(
  floor: string | undefined,
  labels: { ground: string; mezzanine: string; floorPrefix: string; unassigned: string }
): string {
  const clean = normalizeFloorValue(floor);
  if (!clean) return labels.unassigned;
  const upper = clean.toUpperCase();
  if (upper === 'G' || clean === 'الأرضي') return labels.ground;
  if (upper === 'M' || clean === 'الميزانين') return labels.mezzanine;
  if (/^\d+$/.test(clean)) return `${labels.floorPrefix} ${clean}`;
  return clean;
}

export function compareRoomNumbers(a: string | undefined, b: string | undefined): number {
  const na = String(a ?? '').trim().toUpperCase();
  const nb = String(b ?? '').trim().toUpperCase();
  if (na === nb) return 0;
  if (!na) return 1;
  if (!nb) return -1;
  return na.localeCompare(nb, 'en', { numeric: true, sensitivity: 'base' });
}

export function predictNextRoomNumber(
  existingNumbers: ReadonlyArray<string | undefined | null>
): string {
  const existingSet = new Set<string>();
  const prefixStats = new Map<
    string,
    { count: number; maxNum: number; padLen: number; lastIndex: number }
  >();

  existingNumbers.forEach((raw, idx) => {
    const clean = String(raw ?? '').trim().toUpperCase();
    if (!clean) return;
    existingSet.add(clean);

    const match = clean.match(/^(.*?)(\d+)$/);
    if (!match) return;
    const prefix = match[1];
    const numStr = match[2];
    const num = parseInt(numStr, 10);
    if (!Number.isSafeInteger(num) || num < 0) return;

    const padLen = numStr.length > 1 && numStr.startsWith('0') ? numStr.length : 0;
    const prev = prefixStats.get(prefix);
    if (!prev) {
      prefixStats.set(prefix, { count: 1, maxNum: num, padLen, lastIndex: idx });
    } else {
      prev.count += 1;
      if (num > prev.maxNum) {
        prev.maxNum = num;
        prev.padLen = padLen;
      } else if (num === prev.maxNum && padLen > prev.padLen) {
        prev.padLen = padLen;
      }
      prev.lastIndex = idx;
    }
  });

  if (prefixStats.size === 0) return '';

  let chosenPrefix = '';
  let chosenStat: { count: number; maxNum: number; padLen: number; lastIndex: number } | null = null;

  for (const [prefix, stat] of prefixStats.entries()) {
    if (
      !chosenStat ||
      stat.count > chosenStat.count ||
      (stat.count === chosenStat.count && stat.maxNum > chosenStat.maxNum) ||
      (stat.count === chosenStat.count &&
        stat.maxNum === chosenStat.maxNum &&
        stat.lastIndex > chosenStat.lastIndex)
    ) {
      chosenPrefix = prefix;
      chosenStat = stat;
    }
  }

  if (!chosenStat) return '';

  let nextNum = chosenStat.maxNum + 1;
  const maxAttempts = 1000;
  for (let i = 0; i < maxAttempts; i++) {
    const digits =
      chosenStat.padLen > 0 ? String(nextNum).padStart(chosenStat.padLen, '0') : String(nextNum);
    const candidate = `${chosenPrefix}${digits}`;
    if (!existingSet.has(candidate)) {
      return candidate;
    }
    nextNum += 1;
  }

  return '';
}
