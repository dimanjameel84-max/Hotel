import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type {
  ArchivedGroupRoomDetail,
  ArchivedGroupSummary,
  ArchiveRecord,
  KnownGuest,
  PaymentMethod,
  PlayStoreConfig,
  RoomData,
  RoomType,
  UserRole,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'hotel-db.json');

const ROOM_TYPES: RoomType[] = [
  'مفردة',
  'مزدوجة',
  'ثلاثية',
  'رباعية',
  'غرفة وصالة',
  'غرفتين وصالة',
  'VIP',
];
const PAY_METHODS: PaymentMethod[] = ['نقدي', 'FIB', 'Zaincash', 'Fastpay', 'Qcard'];
const ADMIN_LABEL = 'Admin';
const DEFAULT_APP_ICON_URL = '/pwa-512x512.png';
const SESSION_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const TICKET_TTL_MS = 10 * 60 * 1000; // 10 minutes
const INITIAL_TRIAL_DAYS = 15;
const MANDATORY_DEV_PASSWORD = 'mmrrmt83';
const MAX_FAILS = 5;
const MAX_FAILS_GLOBAL = 40;
const FAIL_WINDOW_MS = 10 * 60 * 1000;

function getIsoDateDaysFromNow(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface StoredEmployee {
  id: string;
  name: string;
  passwordHash: string;
}

interface LicenseState {
  active: boolean;
  expiryDate: string; // YYYY-MM-DD or ''
}

interface HotelDatabase {
  isSetup: boolean;
  hotelName: string;
  hotelPhone: string;
  hotelPhone1: string;
  hotelPhone2: string;
  hotelPhone3: string;
  hotelAddress: string;
  hotelEmail: string;
  hotelMapUrl: string;
  hotelLogo: string;
  appIcon: string;
  hotelBarcode: string;
  hotelLocationQr: string;
  adminPasswordHash: string;
  devPasswordHash: string;
  carouselTexts: string[];
  carouselImages: string[];
  employees: StoredEmployee[];
  rooms: RoomData[];
  archive: ArchiveRecord[];
  license: LicenseState;
  playConfig: PlayStoreConfig;
  nextRowCounter: number;
}

interface SessionRecord {
  token: string;
  role: UserRole;
  name: string;
  iat: number;
  expiresAt: number;
}

interface TicketRecord {
  actorName: string;
  sessionHash: string;
  expiresAt: number;
}

const sessions = new Map<string, SessionRecord>();
const revokedAtByUser = new Map<string, number>();
const actorTickets = new Map<string, TicketRecord>();
const failBuckets = new Map<string, { count: number; resetAt: number }>();

let lockQueue: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const next = lockQueue.then(() => fn());
  lockQueue = next.catch(() => undefined);
  return next;
}

function ensureStorageDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function createDefaultDb(): HotelDatabase {
  return {
    isSetup: false,
    hotelName: '',
    hotelPhone: '',
    hotelPhone1: '',
    hotelPhone2: '',
    hotelPhone3: '',
    hotelAddress: '',
    hotelEmail: '',
    hotelMapUrl: '',
    hotelLogo: DEFAULT_APP_ICON_URL,
    appIcon: DEFAULT_APP_ICON_URL,
    hotelBarcode: '',
    hotelLocationQr: '',
    adminPasswordHash: '',
    devPasswordHash: '',
    carouselTexts: [],
    carouselImages: [],
    employees: [],
    rooms: [],
    archive: [],
    license: {
      active: true,
      expiryDate: '',
    },
    playConfig: {
      packageName: 'com.rtm.hotel',
      sha256Fingerprints: [],
      appName: 'rTm لإدارة الفنادق',
      shortName: 'rTm',
      versionName: '1.0.0',
    },
    nextRowCounter: 2,
  };
}

function normalizeStoredRoom(raw: RoomData): RoomData {
  return {
    ...raw,
    discountPercent: raw.discountPercent ?? '',
    discountAmount: raw.discountAmount ?? '',
    totalAmount: raw.totalAmount ?? '',
    groupPersonPrice: raw.groupPersonPrice ?? '',
    images: Array.isArray(raw.images) ? raw.images : [],
  };
}

function readDb(): HotelDatabase {
  ensureStorageDirs();
  if (!fs.existsSync(DB_PATH)) {
    const initial = createDefaultDb();
    writeDbAtomic(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<HotelDatabase>;
    const def = createDefaultDb();
    return {
      ...def,
      ...parsed,
      hotelPhone1: parsed.hotelPhone1 ?? '',
      hotelPhone2: parsed.hotelPhone2 ?? '',
      hotelPhone3: parsed.hotelPhone3 ?? '',
      hotelAddress: parsed.hotelAddress ?? '',
      hotelEmail: parsed.hotelEmail ?? '',
      hotelMapUrl: parsed.hotelMapUrl ?? '',
      hotelLogo:
        !parsed.hotelLogo ||
        parsed.hotelLogo === '/pwa-192x192.png' ||
        parsed.hotelLogo === 'https://i.imgur.com/vunp4Ja.jpeg'
          ? DEFAULT_APP_ICON_URL
          : parsed.hotelLogo,
      appIcon: DEFAULT_APP_ICON_URL,
      hotelBarcode: parsed.hotelBarcode ?? '',
      hotelLocationQr: parsed.hotelLocationQr ?? '',
      license: { ...def.license, ...(parsed.license || {}) },
      playConfig: { ...def.playConfig, ...(parsed.playConfig || {}) },
      employees: Array.isArray(parsed.employees) ? parsed.employees : [],
      rooms: Array.isArray(parsed.rooms) ? parsed.rooms.map(normalizeStoredRoom) : [],
      archive: Array.isArray(parsed.archive) ? parsed.archive : [],
      carouselTexts: Array.isArray(parsed.carouselTexts) ? parsed.carouselTexts : [],
      carouselImages: Array.isArray(parsed.carouselImages) ? parsed.carouselImages : [],
    };
  } catch {
    return createDefaultDb();
  }
}

function writeDbAtomic(db: HotelDatabase): void {
  ensureStorageDirs();
  const tmpPath = `${DB_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

/* ======================= Helpers & Sanitizers ======================= */

function latinDigits(s: unknown): string {
  return String(s ?? '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function cleanText(v: unknown, max = 300): string {
  const s = String(v ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .replace(/^[=+\-@\s]+/, '');
  return s.length > max ? s.slice(0, max) : s;
}

function cleanPhone(v: unknown): string {
  return latinDigits(v).replace(/[^\d+]/g, '').slice(0, 24);
}

function cleanEmail(v: unknown): string {
  const s = String(v ?? '').trim();
  if (!s) return '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(s) ? s.slice(0, 120) : '';
}

function cleanMapUrl(v: unknown): string {
  const s = latinDigits(String(v ?? '')).trim();
  if (!s) return '';
  const coordMatch = s.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${coordMatch[1]},${coordMatch[2]}`)}`;
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 800);
    }
  } catch {
    return '';
  }
  return '';
}

function cleanNum(v: unknown): number | '' {
  if (v === '' || v === null || v === undefined) return '';
  const n = Number(latinDigits(v).replace(/,/g, '').replace(/[^\d.-]/g, ''));
  return Number.isNaN(n) ? 0 : n;
}

function cleanDate(v: unknown): string {
  const s = latinDigits(v).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

function cleanPayMethod(v: unknown, fallback: PaymentMethod): PaymentMethod {
  const s = String(v ?? '').trim() as PaymentMethod;
  return PAY_METHODS.includes(s) ? s : fallback;
}

function normBeds(v: unknown): string {
  const s = latinDigits(v)
    .replace(/\s+/g, '')
    .replace(/[^0-9+]/g, '')
    .replace(/\+{2,}/g, '+')
    .replace(/^\+|\+$/g, '');
  return s || '1';
}

function cleanImageUrl(url: unknown): string {
  const raw = String(url ?? '').trim();
  if (!raw) return '';
  if (raw.startsWith('/')) return raw;
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(raw)) {
    return raw.length <= 7_500_000 ? raw : '';
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function formatTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function calcNightsServer(fromStr: string, toStr: string, fallbackNights: number): number {
  if (fromStr && toStr) {
    const [fy, fm, fd] = fromStr.split('-').map(Number);
    const [ty, tm, td] = toStr.split('-').map(Number);
    const ms1 = Date.UTC(fy, fm - 1, fd);
    const ms2 = Date.UTC(ty, tm - 1, td);
    if (!Number.isNaN(ms1) && !Number.isNaN(ms2) && ms2 > ms1) {
      return Math.round((ms2 - ms1) / 86400000);
    }
  }
  return Math.max(0, Math.round(fallbackNights || 0));
}

function extractCheckoutDay(checkedOutBy: string, toDateFallback: string): string {
  const m = String(checkedOutBy || '').match(/(\d{4}-\d{2}-\d{2})/);
  if (m && cleanDate(m[1])) return m[1];
  return cleanDate(toDateFallback);
}

function collectHotelUniquePhonesServer(db: HotelDatabase): string[] {
  const raw = [db.hotelPhone1, db.hotelPhone2, db.hotelPhone3];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of raw) {
    const clean = String(p || '').trim();
    if (!clean) continue;
    const key = clean.replace(/\s+/g, '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function collectKnownGuests(db: HotelDatabase): KnownGuest[] {
  const seen = new Set<string>();
  const out: KnownGuest[] = [];
  const pushItem = (nameRaw: string, phoneRaw: string, companyRaw: string) => {
    const name = String(nameRaw || '').trim();
    const phone = String(phoneRaw || '').trim();
    const company = String(companyRaw || '').trim();
    if (!name && !phone) return;
    const key = `${name.toLowerCase()}||${phone}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ name, phone, company });
  };

  for (let i = db.archive.length - 1; i >= 0 && out.length < 150; i--) {
    const a = db.archive[i];
    pushItem(a.guestName, a.phone, a.companyName);
  }
  for (const r of db.rooms) {
    if (out.length >= 150) break;
    if (r.guestName || r.phone) pushItem(r.guestName, r.phone, r.companyName);
    if (out.length >= 150) break;
    if (r.hasBooking && (r.bookingCustomer || r.bookingPhone)) {
      pushItem(r.bookingCustomer, r.bookingPhone, '');
    }
  }
  return out;
}

function computeServerStayPricing(params: {
  companyName: string;
  nights: number;
  guestsCount: number;
  groupPersonPrice: number;
  price: number;
  discountType?: string;
  discountPercent?: number;
  discountAmount?: number;
  paidAmount?: number;
}) {
  const company = params.companyName.trim();
  const nights = Math.max(0, Math.round(params.nights || 0));
  const guestsCount = Math.max(1, Math.round(params.guestsCount || 1));

  if (company) {
    const personPrice = Math.max(0, Math.round(params.groupPersonPrice || 0));
    const basePrice = Math.max(0, Math.round(params.price || 0));
    const nightlyRate = personPrice > 0 ? personPrice * guestsCount : basePrice;
    const finalTotal = Math.max(0, nights * nightlyRate);
    return {
      isGroup: true,
      guestsCount,
      nights,
      personPrice,
      nightlyRate,
      discountPercent: 0,
      discountAmount: 0,
      finalTotal,
      paidAmount: 0,
      remainingAmount: 0,
    };
  }

  const nightlyRate = Math.max(0, Math.round(params.price || 0));
  const grossTotal = Math.max(0, nights * nightlyRate);
  const rawPct = Math.max(0, Number(params.discountPercent || 0));
  const rawAmt = Math.max(0, Math.round(Number(params.discountAmount || 0)));

  let discountPercent = 0;
  let discountAmount = 0;
  if (params.discountType === 'amount' || (rawAmt > 0 && rawPct === 0)) {
    discountAmount = Math.min(grossTotal, rawAmt);
    discountPercent = grossTotal > 0 ? Math.round((discountAmount / grossTotal) * 10000) / 100 : 0;
  } else if (rawPct > 0) {
    discountPercent = Math.min(100, rawPct);
    discountAmount = Math.round((grossTotal * discountPercent) / 100);
  }

  const finalTotal = Math.max(0, grossTotal - discountAmount);
  const paidAmount = Math.min(finalTotal, Math.max(0, Math.round(params.paidAmount || 0)));
  const remainingAmount = Math.max(0, finalTotal - paidAmount);

  return {
    isGroup: false,
    guestsCount,
    nights,
    personPrice: 0,
    nightlyRate,
    discountPercent,
    discountAmount,
    finalTotal,
    paidAmount,
    remainingAmount,
  };
}

/* ======================= Hashing, Sessions & Rate Limiting ======================= */

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain.trim(), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(storedHash: string, plain: string): boolean {
  const pw = String(plain ?? '').trim();
  if (!storedHash || !pw) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  try {
    const expected = Buffer.from(hex, 'hex');
    const actual = crypto.scryptSync(pw, salt, 64);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function shortHash(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex').slice(0, 20);
}

function revokeKey(role: UserRole, name: string): string {
  return role === 'ADMIN' ? 'ADMIN' : `EMP_${shortHash(name)}`;
}

function revokeUser(role: UserRole, name: string): void {
  revokedAtByUser.set(revokeKey(role, name), Date.now());
}

function createSession(role: UserRole, name: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  sessions.set(token, {
    token,
    role,
    name,
    iat: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  return token;
}

function assertNotLocked(key: string, max: number): void {
  const bucket = failBuckets.get(key);
  if (!bucket) return;
  if (Date.now() > bucket.resetAt) {
    failBuckets.delete(key);
    return;
  }
  if (bucket.count >= max) {
    throw new HttpError(429, 'محاولات خاطئة كثيرة. أعد المحاولة بعد 10 دقائق.');
  }
}

function registerFail(keys: string[]): void {
  const now = Date.now();
  for (const k of keys) {
    const cur = failBuckets.get(k);
    if (!cur || now > cur.resetAt) {
      failBuckets.set(k, { count: 1, resetAt: now + FAIL_WINDOW_MS });
    } else {
      cur.count += 1;
    }
  }
}

function clearFails(key: string): void {
  failBuckets.delete(key);
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function extractBearer(req: Request): string {
  const auth = String(req.headers.authorization || '');
  if (!auth.startsWith('Bearer ')) return '';
  return auth.slice(7).trim();
}

function requireSession(req: Request): SessionRecord {
  const token = extractBearer(req);
  if (!/^[a-f0-9]{64}$/.test(token)) {
    throw new HttpError(401, 'SESSION_EXPIRED');
  }
  const sess = sessions.get(token);
  if (!sess || Date.now() > sess.expiresAt) {
    sessions.delete(token);
    throw new HttpError(401, 'SESSION_EXPIRED');
  }
  const revokedAt = revokedAtByUser.get(revokeKey(sess.role, sess.name));
  if (revokedAt && revokedAt > sess.iat) {
    sessions.delete(token);
    throw new HttpError(401, 'SESSION_EXPIRED');
  }
  sess.expiresAt = Date.now() + SESSION_TTL_MS;
  return sess;
}

function requireAdmin(req: Request): SessionRecord {
  const sess = requireSession(req);
  if (sess.role !== 'ADMIN') {
    throw new HttpError(403, 'هذه العملية متاحة للمدير فقط.');
  }
  return sess;
}

function createTicket(sess: SessionRecord, actorName: string): string {
  const id = crypto.randomBytes(16).toString('hex');
  actorTickets.set(id, {
    actorName,
    sessionHash: shortHash(sess.token),
    expiresAt: Date.now() + TICKET_TTL_MS,
  });
  return id;
}

function consumeTicket(sess: SessionRecord, ticket?: string): string {
  if (!ticket) return sess.name;
  const rec = actorTickets.get(String(ticket));
  actorTickets.delete(String(ticket));
  if (!rec || Date.now() > rec.expiresAt) {
    throw new HttpError(400, 'انتهت صلاحية اعتماد الهوية. أعد إدخال الرمز السري.');
  }
  if (rec.sessionHash !== shortHash(sess.token)) {
    throw new HttpError(403, 'اعتماد الهوية غير صالح لهذه الجلسة.');
  }
  return rec.actorName;
}

function checkLicense(db: HotelDatabase): { expired: boolean; active: boolean; message?: string } {
  if (!db.isSetup) {
    return { expired: false, active: db.license.active };
  }
  if (!db.license.active) {
    return {
      expired: true,
      active: false,
      message: 'انتهت صلاحية تفعيل النظام أو تم إيقافه. يرجى مراجعة المطور لتجديد الترخيص.',
    };
  }
  if (db.license.expiryDate) {
    const exp = new Date(`${db.license.expiryDate}T23:59:59.999`);
    if (!Number.isNaN(exp.getTime()) && Date.now() > exp.getTime()) {
      db.license.active = false;
      writeDbAtomic(db);
      return {
        expired: true,
        active: false,
        message: 'انتهت صلاحية تفعيل النظام. يرجى مراجعة المطور لتجديد الترخيص.',
      };
    }
  }
  return { expired: false, active: true };
}

function authenticateUser(
  db: HotelDatabase,
  name: string,
  pass: string
): { role: UserRole; name: string } | null {
  const trimmed = String(name || '').trim();
  if (trimmed === 'ADMIN' || trimmed === '__ADMIN__') {
    if (!verifyPassword(db.adminPasswordHash, pass)) return null;
    return { role: 'ADMIN', name: ADMIN_LABEL };
  }
  const emp = db.employees.find((e) => e.name === trimmed);
  if (!emp) return null;
  if (!verifyPassword(emp.passwordHash, pass)) return null;
  return { role: 'EMP', name: emp.name };
}

function buildBrandFields(db: HotelDatabase) {
  const effectiveLogo =
    !db.hotelLogo ||
    db.hotelLogo === '/pwa-192x192.png' ||
    db.hotelLogo === 'https://i.imgur.com/vunp4Ja.jpeg'
      ? DEFAULT_APP_ICON_URL
      : db.hotelLogo;
  const hasCustomLogo = Boolean(
    db.hotelLogo &&
      db.hotelLogo !== DEFAULT_APP_ICON_URL &&
      db.hotelLogo !== '/pwa-192x192.png' &&
      db.hotelLogo !== 'https://i.imgur.com/vunp4Ja.jpeg'
  );
  return {
    hotelName: db.hotelName,
    hotelPhone: db.hotelPhone,
    hotelPhone1: db.hotelPhone1,
    hotelPhone2: db.hotelPhone2,
    hotelPhone3: db.hotelPhone3,
    hotelPhones: collectHotelUniquePhonesServer(db),
    hotelAddress: db.hotelAddress,
    hotelEmail: db.hotelEmail,
    hotelMapUrl: db.hotelMapUrl,
    hotelLogo: effectiveLogo,
    appIcon: DEFAULT_APP_ICON_URL,
    hotelBarcode: db.hotelBarcode,
    hotelLocationQr: db.hotelLocationQr,
    hasCustomLogo,
    hasCustomBarcode: Boolean(db.hotelBarcode),
    hasLocationQr: Boolean(db.hotelLocationQr),
  };
}

function buildAppState(db: HotelDatabase, sess: SessionRecord | null) {
  const lic = checkLicense(db);
  const brand = buildBrandFields(db);

  if (lic.expired) {
    return {
      isSetup: db.isSetup,
      isExpired: true,
      isActivated: false,
      message: lic.message,
      ...brand,
      carouselTexts: [],
      carouselImages: [],
      employees: [],
      rooms: [],
    };
  }

  if (!db.isSetup) {
    return {
      isSetup: false,
      isActivated: lic.active,
      ...brand,
      hotelName: '',
      hotelPhone: '',
      hotelLogo: DEFAULT_APP_ICON_URL,
      appIcon: DEFAULT_APP_ICON_URL,
      carouselTexts: [],
      carouselImages: [],
      employees: [],
      rooms: [],
    };
  }

  const employees = db.employees.map((e) => ({ name: e.name }));
  const publicRooms = db.rooms
    .filter((r) => (r.status || 'متاحة').trim() === 'متاحة')
    .map((r) => ({
      id: r.id,
      number: r.number,
      type: r.type,
      beds: r.beds,
      status: 'متاحة' as const,
      hasBooking: r.hasBooking,
      images: r.images || [],
    }));

  if (!sess) {
    return {
      isSetup: true,
      isActivated: lic.active,
      ...brand,
      carouselTexts: db.carouselTexts,
      carouselImages: db.carouselImages,
      employees,
      rooms: publicRooms,
    };
  }

  return {
    isSetup: true,
    isActivated: lic.active,
    ...brand,
    carouselTexts: db.carouselTexts,
    carouselImages: db.carouselImages,
    employees,
    rooms: db.rooms,
    knownGuests: collectKnownGuests(db),
    ...(sess.role === 'ADMIN' ? { playConfig: db.playConfig } : {}),
  };
}

function emptyCleaningFields(room: RoomData): RoomData {
  return {
    ...room,
    status: 'تحت التنظيف',
    fromDate: '',
    toDate: '',
    guestName: '',
    companyName: '',
    phone: '',
    nights: '',
    guestsCount: '',
    price: '',
    discountPercent: '',
    discountAmount: '',
    totalAmount: '',
    groupPersonPrice: '',
    paidAmount: '',
    remainingAmount: '',
    notes: '',
    paymentMethod: 'نقدي',
    lastModifiedBy: '',
  };
}

function verifyDeveloperPasscode(db: HotelDatabase, password: string): boolean {
  const envPass = String(process.env.DEV_PASSWORD || '').trim();
  const candidate = String(password || '').trim();
  if (!candidate) return false;
  if (envPass) {
    const a = Buffer.from(envPass, 'utf8');
    const b = Buffer.from(candidate, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  if (!db.devPasswordHash) return false;
  return verifyPassword(db.devPasswordHash, candidate);
}

function isDevConfigured(db: HotelDatabase): boolean {
  return Boolean(String(process.env.DEV_PASSWORD || '').trim() || db.devPasswordHash);
}

/* ======================= Express App ======================= */

async function startServer() {
  ensureStorageDirs();
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '15mb' }));

  // Google Play Digital Asset Links endpoint for TWA (Trusted Web Activity)
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const db = readDb();
    const pkg = db.playConfig.packageName || 'com.rtm.hotel';
    const fingerprints =
      db.playConfig.sha256Fingerprints && db.playConfig.sha256Fingerprints.length > 0
        ? db.playConfig.sha256Fingerprints
        : ['00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00'];
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: pkg,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ]);
  });

  // Public state
  app.get('/api/public', (_req, res) => {
    const db = readDb();
    res.json(buildAppState(db, null));
  });

  // First-run Hotel Setup
  app.post('/api/setup', async (req, res, next) => {
    try {
      const result = await withLock(() => {
        const db = readDb();
        if (db.isSetup) {
          throw new HttpError(409, 'النظام مهيّأ مسبقاً. لا يمكن إعادة التهيئة من الواجهة.');
        }
        const hotelName = cleanText(req.body?.hotelName, 80);
        const adminPass = String(req.body?.adminPass || '').trim();
        const hotelPhone = cleanPhone(req.body?.hotelPhone);
        const packageName = cleanText(req.body?.packageName, 120) || 'com.rtm.hotel';

        if (!hotelName || !adminPass) {
          throw new HttpError(400, 'أكمل الحقول المطلوبة (اسم الفندق ورمز المدير).');
        }
        if (adminPass.length < 3) {
          throw new HttpError(400, 'رمز المدير يجب ألا يقل عن 3 رموز.');
        }

        db.isSetup = true;
        db.hotelName = hotelName;
        db.hotelPhone = hotelPhone;
        db.hotelAddress = cleanText(req.body?.hotelAddress, 200);
        db.hotelPhone1 = cleanPhone(req.body?.hotelPhone1);
        db.hotelPhone2 = cleanPhone(req.body?.hotelPhone2);
        db.hotelPhone3 = cleanPhone(req.body?.hotelPhone3);
        db.hotelEmail = cleanEmail(req.body?.hotelEmail);
        db.hotelMapUrl = cleanMapUrl(req.body?.hotelMapUrl);
        db.adminPasswordHash = hashPassword(adminPass);
        db.devPasswordHash = hashPassword(MANDATORY_DEV_PASSWORD);
        db.license = { active: true, expiryDate: getIsoDateDaysFromNow(INITIAL_TRIAL_DAYS) };
        db.playConfig = {
          ...db.playConfig,
          packageName: /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(packageName)
            ? packageName
            : 'com.rtm.hotel',
          appName: hotelName,
          shortName: 'rTm',
        };
        writeDbAtomic(db);

        const sess: SessionRecord = {
          token: createSession('ADMIN', ADMIN_LABEL),
          role: 'ADMIN',
          name: ADMIN_LABEL,
          iat: Date.now(),
          expiresAt: Date.now() + SESSION_TTL_MS,
        };
        return {
          success: true,
          token: sess.token,
          role: sess.role,
          name: sess.name,
          data: buildAppState(db, sess),
        };
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Login
  app.post('/api/auth/login', (req, res, next) => {
    try {
      const name = String(req.body?.name || '').trim();
      const pass = String(req.body?.pass || '');
      const uKey = `u:${shortHash(name)}`;
      assertNotLocked(uKey, MAX_FAILS);
      assertNotLocked('g', MAX_FAILS_GLOBAL);

      const db = readDb();
      const lic = checkLicense(db);
      if (lic.expired) {
        return res.json({ success: false, expired: true, message: lic.message });
      }

      const who = authenticateUser(db, name, pass);
      if (!who) {
        registerFail([uKey, 'g']);
        return res.status(401).json({ success: false, message: 'الحساب أو الرمز السري غير صحيح.' });
      }

      clearFails(uKey);
      const token = createSession(who.role, who.name);
      res.json({ success: true, token, role: who.role, name: who.name });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearer(req);
    if (token) sessions.delete(token);
    res.json({ success: true });
  });

  app.post('/api/auth/verify-actor', (req, res, next) => {
    try {
      const sess = requireSession(req);
      const name = String(req.body?.name || '').trim();
      const pass = String(req.body?.pass || '');
      const uKey = `a:${shortHash(name)}`;
      assertNotLocked(uKey, MAX_FAILS);
      assertNotLocked('g', MAX_FAILS_GLOBAL);

      const db = readDb();
      const who = authenticateUser(db, name, pass);
      if (!who) {
        registerFail([uKey, 'g']);
        return res.status(401).json({ success: false, message: 'تحقق من الحساب والرمز السري.' });
      }
      clearFails(uKey);
      res.json({
        success: true,
        actorName: who.name,
        ticket: createTicket(sess, who.name),
      });
    } catch (err) {
      next(err);
    }
  });

  // Full authenticated state
  app.get('/api/state', (req, res, next) => {
    try {
      const sess = requireSession(req);
      const db = readDb();
      res.json(buildAppState(db, sess));
    } catch (err) {
      next(err);
    }
  });

  // Admin: update own credentials
  app.post('/api/admin/credentials', async (req, res, next) => {
    try {
      requireAdmin(req);
      assertNotLocked('adm', MAX_FAILS);
      const currentPass = String(req.body?.currentPass || '');
      const newPass = String(req.body?.newPass || '').trim();
      if (!newPass || newPass.length < 3) {
        return res.status(400).json({ success: false, message: 'يرجى إدخال رقم سري جديد لا يقل عن 3 رموز.' });
      }
      const result = await withLock(() => {
        const db = readDb();
        if (!verifyPassword(db.adminPasswordHash, currentPass)) {
          registerFail(['adm']);
          return { success: false, message: 'الرقم السري الحالي للأدمن غير صحيح.' };
        }
        clearFails('adm');
        db.adminPasswordHash = hashPassword(newPass);
        writeDbAtomic(db);
        revokeUser('ADMIN', ADMIN_LABEL);
        return {
          success: true,
          token: createSession('ADMIN', ADMIN_LABEL),
          message: 'تم تحديث الرقم السري للأدمن بنجاح.',
        };
      });
      res.status(result.success ? 200 : 401).json(result);
    } catch (err) {
      next(err);
    }
  });

  // Admin: hotel settings, contact, barcode, location QR & showcase
  app.post('/api/admin/hotel-settings', async (req, res, next) => {
    try {
      const sess = requireAdmin(req);
      const body = req.body || {};
      if ('hotelEmail' in body && String(body.hotelEmail || '').trim() && !cleanEmail(body.hotelEmail)) {
        throw new HttpError(400, 'صيغة البريد الإلكتروني غير صالحة.');
      }
      if ('hotelMapUrl' in body && String(body.hotelMapUrl || '').trim() && !cleanMapUrl(body.hotelMapUrl)) {
        throw new HttpError(400, 'أدخل رابط خرائط جوجل (http/https) أو إحداثيات صحيحة.');
      }

      const result = await withLock(() => {
        const db = readDb();
        const hotelName = cleanText(body.hotelName, 80);
        const hotelPhone = cleanPhone(body.hotelPhone);
        if (hotelName) db.hotelName = hotelName;
        if ('hotelPhone' in body) db.hotelPhone = hotelPhone;

        if ('hotelAddress' in body) db.hotelAddress = cleanText(body.hotelAddress, 200);
        if ('hotelPhone1' in body) db.hotelPhone1 = cleanPhone(body.hotelPhone1);
        if ('hotelPhone2' in body) db.hotelPhone2 = cleanPhone(body.hotelPhone2);
        if ('hotelPhone3' in body) db.hotelPhone3 = cleanPhone(body.hotelPhone3);
        if ('hotelEmail' in body) db.hotelEmail = cleanEmail(body.hotelEmail);

        if (body.clearLocation === true) {
          db.hotelMapUrl = '';
          db.hotelLocationQr = '';
        } else {
          if ('hotelMapUrl' in body) db.hotelMapUrl = cleanMapUrl(body.hotelMapUrl);
          if ('hotelLocationQr' in body) {
            db.hotelLocationQr = cleanImageUrl(body.hotelLocationQr);
          }
        }

        if (body.removeLogo === true) {
          db.hotelLogo = DEFAULT_APP_ICON_URL;
        } else if ('hotelLogo' in body) {
          const logo = cleanImageUrl(body.hotelLogo);
          if (logo) db.hotelLogo = logo;
        }

        // C2 System Icon is immutable and cannot be replaced by anyone
        db.appIcon = DEFAULT_APP_ICON_URL;

        if (body.removeBarcode === true) {
          db.hotelBarcode = '';
        } else if ('hotelBarcode' in body) {
          db.hotelBarcode = cleanImageUrl(body.hotelBarcode);
        }

        if (Array.isArray(body.carouselTexts)) {
          db.carouselTexts = body.carouselTexts
            .map((t: unknown) => cleanText(t, 200))
            .filter(Boolean)
            .slice(0, 10);
        }
        if (Array.isArray(body.carouselImages)) {
          db.carouselImages = body.carouselImages
            .map((u: unknown) => cleanImageUrl(u))
            .filter(Boolean)
            .slice(0, 10);
        }
        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Admin: Employees CRUD
  app.post('/api/admin/employees', async (req, res, next) => {
    try {
      const sess = requireAdmin(req);
      const name = cleanText(req.body?.name, 60);
      const pass = String(req.body?.pass || '').trim();
      if (!name) throw new HttpError(400, 'يرجى إدخال اسم الموظف.');
      if (name.toLowerCase() === 'admin' || name === 'مدير') {
        throw new HttpError(400, 'هذا الاسم محجوز للنظام.');
      }
      if (!pass || pass.length < 3) {
        throw new HttpError(400, 'الرمز السري يجب ألا يقل عن 3 رموز.');
      }
      const result = await withLock(() => {
        const db = readDb();
        if (db.employees.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
          throw new HttpError(409, 'اسم الموظف مسجل مسبقاً.');
        }
        db.employees.push({
          id: crypto.randomUUID(),
          name,
          passwordHash: hashPassword(pass),
        });
        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/admin/employees/:idx', async (req, res, next) => {
    try {
      const sess = requireAdmin(req);
      const idx = Number(req.params.idx);
      const originalName = String(req.body?.originalName || '').trim();
      const newName = cleanText(req.body?.newName, 60);
      const newPass = String(req.body?.newPass || '').trim();
      if (!newName) throw new HttpError(400, 'يرجى إدخال اسم الموظف.');
      if (newName.toLowerCase() === 'admin' || newName === 'مدير') {
        throw new HttpError(400, 'هذا الاسم محجوز للنظام.');
      }
      if (newPass && newPass.length < 3) {
        throw new HttpError(400, 'الرمز السري يجب ألا يقل عن 3 رموز.');
      }
      const result = await withLock(() => {
        const db = readDb();
        let targetIdx = db.employees.findIndex((e) => e.name === originalName);
        if (targetIdx === -1 && Number.isInteger(idx) && idx >= 0 && idx < db.employees.length) {
          targetIdx = idx;
        }
        if (targetIdx === -1) throw new HttpError(404, 'تعذر العثور على سجل الموظف المطلوب تعديله.');
        if (
          db.employees.some(
            (e, i) => i !== targetIdx && e.name.toLowerCase() === newName.toLowerCase()
          )
        ) {
          throw new HttpError(409, 'اسم الموظف مسجل مسبقاً.');
        }
        const prev = db.employees[targetIdx];
        db.employees[targetIdx] = {
          ...prev,
          name: newName,
          passwordHash: newPass ? hashPassword(newPass) : prev.passwordHash,
        };
        writeDbAtomic(db);
        revokeUser('EMP', prev.name);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/employees/:idx', async (req, res, next) => {
    try {
      const sess = requireAdmin(req);
      const idx = Number(req.params.idx);
      const empName = String(req.query.name || req.body?.name || '').trim();
      const result = await withLock(() => {
        const db = readDb();
        let targetIdx = db.employees.findIndex((e) => e.name === empName);
        if (targetIdx === -1 && Number.isInteger(idx) && idx >= 0 && idx < db.employees.length) {
          targetIdx = idx;
        }
        if (targetIdx === -1) throw new HttpError(404, 'تعذر العثور على سجل الموظف المطلوب حذفه.');
        const removed = db.employees.splice(targetIdx, 1)[0];
        writeDbAtomic(db);
        revokeUser('EMP', removed.name);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Admin: Rooms CRUD + Maintenance toggle
  app.post('/api/admin/rooms', async (req, res, next) => {
    try {
      const sess = requireAdmin(req);
      const number = cleanText(req.body?.number, 20);
      const type = String(req.body?.type || '').trim() as RoomType;
      const beds = normBeds(req.body?.beds);
      const images = Array.isArray(req.body?.images)
        ? req.body.images.map(cleanImageUrl).filter(Boolean).slice(0, 6)
        : [];
      if (!number) throw new HttpError(400, 'أدخل رقم الغرفة.');
      if (!ROOM_TYPES.includes(type)) throw new HttpError(400, 'نوع الغرفة غير صالح.');

      const result = await withLock(() => {
        const db = readDb();
        if (db.rooms.some((r) => r.number.toLowerCase() === number.toLowerCase())) {
          throw new HttpError(409, `رقم الغرفة (${number}) موجود مسبقاً!`);
        }
        const rowIndex = db.nextRowCounter++;
        db.rooms.push({
          id: crypto.randomUUID(),
          rowIndex,
          number,
          type,
          beds,
          status: 'متاحة',
          fromDate: '',
          toDate: '',
          guestName: '',
          companyName: '',
          phone: '',
          nights: '',
          guestsCount: '',
          price: '',
          discountPercent: '',
          discountAmount: '',
          totalAmount: '',
          groupPersonPrice: '',
          paidAmount: '',
          remainingAmount: '',
          notes: '',
          paymentMethod: 'نقدي',
          lastModifiedBy: '',
          images,
          hasBooking: false,
          bookingStatus: '',
          bookingFrom: '',
          bookingTo: '',
          bookingCustomer: '',
          bookingPhone: '',
          bookingPrice: '',
          bookingBy: '',
          bookingPayment: 'FIB',
          bookingDeposit: '',
        });
        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/admin/rooms/:rowIndex', async (req, res, next) => {
    try {
      const sess = requireAdmin(req);
      const rowIndex = Number(req.params.rowIndex);
      const number = cleanText(req.body?.number, 20);
      const type = String(req.body?.type || '').trim() as RoomType;
      const beds = normBeds(req.body?.beds);
      const images = Array.isArray(req.body?.images)
        ? req.body.images.map(cleanImageUrl).filter(Boolean).slice(0, 6)
        : undefined;
      const hasMaintFlag = typeof req.body?.isMaintenance === 'boolean';
      const isMaintenance = Boolean(req.body?.isMaintenance);

      if (!number) throw new HttpError(400, 'أدخل رقم الغرفة.');
      if (!ROOM_TYPES.includes(type)) throw new HttpError(400, 'نوع الغرفة غير صالح.');

      const result = await withLock(() => {
        const db = readDb();
        const target = db.rooms.find((r) => r.rowIndex === rowIndex);
        if (!target) throw new HttpError(404, 'تعذر العثور على الغرفة.');
        if (
          db.rooms.some(
            (r) => r.rowIndex !== rowIndex && r.number.toLowerCase() === number.toLowerCase()
          )
        ) {
          throw new HttpError(409, `رقم الغرفة (${number}) مستخدم لغرفة أخرى!`);
        }
        if (hasMaintFlag) {
          if (target.status === 'مشغولة' && isMaintenance) {
            throw new HttpError(400, 'لا يمكن وضع غرفة مشغولة تحت الصيانة.');
          }
          if (target.status !== 'مشغولة') {
            target.status = isMaintenance ? 'تحت الصيانة' : target.status === 'تحت الصيانة' ? 'متاحة' : target.status;
          }
        }
        target.number = number;
        target.type = type;
        target.beds = beds;
        if (images !== undefined) target.images = images;
        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/rooms/:rowIndex/maintenance', async (req, res, next) => {
    try {
      const sess = requireAdmin(req);
      const rowIndex = Number(req.params.rowIndex);
      const underMaintenance = Boolean(req.body?.underMaintenance);

      const result = await withLock(() => {
        const db = readDb();
        const target = db.rooms.find((r) => r.rowIndex === rowIndex);
        if (!target) throw new HttpError(404, 'تعذر العثور على الغرفة.');
        if (target.status === 'مشغولة' && underMaintenance) {
          throw new HttpError(400, 'لا يمكن وضع غرفة مشغولة تحت الصيانة.');
        }
        target.status = underMaintenance ? 'تحت الصيانة' : 'متاحة';
        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/rooms/:rowIndex', async (req, res, next) => {
    try {
      const sess = requireAdmin(req);
      const rowIndex = Number(req.params.rowIndex);
      const result = await withLock(() => {
        const db = readDb();
        const idx = db.rooms.findIndex((r) => r.rowIndex === rowIndex);
        if (idx === -1) throw new HttpError(404, 'تعذر العثور على الغرفة.');
        db.rooms.splice(idx, 1);
        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Cleaning completion confirmation (Staff or Admin)
  app.post('/api/rooms/:rowIndex/cleaning-done', async (req, res, next) => {
    try {
      const sess = requireSession(req);
      const rowIndex = Number(req.params.rowIndex);

      const result = await withLock(() => {
        const db = readDb();
        const room = db.rooms.find((r) => r.rowIndex === rowIndex);
        if (!room) throw new HttpError(404, 'تعذر العثور على الغرفة.');
        const currentStatus = String(room.status || 'متاحة').trim();
        if (currentStatus === 'مشغولة') {
          throw new HttpError(400, 'الغرفة مشغولة حالياً ولا يمكن تحويلها.');
        }
        if (currentStatus === 'تحت الصيانة') {
          throw new HttpError(400, 'الغرفة محددة تحت الصيانة من قبل الإدارة.');
        }
        room.status = 'متاحة';
        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Room Operations (Staff or Admin)
  app.post('/api/rooms/booking', async (req, res, next) => {
    try {
      const sess = requireSession(req);
      const data = req.body || {};
      const rowIndex = Number(data.rowIndex);
      const result = await withLock(() => {
        const db = readDb();
        const room = db.rooms.find((r) => r.rowIndex === rowIndex);
        if (!room) throw new HttpError(404, 'تعذر العثور على الغرفة.');

        const curStatus = String(room.status || 'متاحة').trim();
        if (curStatus === 'تحت الصيانة') {
          throw new HttpError(400, 'الغرفة محددة تحت الصيانة من قبل الإدارة ولا يمكن تسكينها.');
        }
        if (curStatus === 'تحت التنظيف') {
          throw new HttpError(400, 'الغرفة تحت التنظيف. يرجى تأكيد إتمام التنظيف وإتاحتها أولاً.');
        }

        const actor = consumeTicket(sess, data.actorTicket);
        const timestamp = formatTimestamp();
        const actionLabel = data.isEdit ? 'تمديد' : 'تسجيل سكن';
        const modifierInfo = `${actor} (${actionLabel} في ${timestamp})`;
        const combinedModifier = room.lastModifiedBy
          ? `${room.lastModifiedBy} ➔ ${modifierInfo}`
          : modifierInfo;

        const fromDate = cleanDate(data.fromDate);
        const toDate = cleanDate(data.toDate);
        const company = cleanText(data.companyName, 100);
        const nights = calcNightsServer(fromDate, toDate, Number(cleanNum(data.nights) || 0));
        const guestsCount = Math.max(1, Math.round(Number(cleanNum(data.guestsCount) || 1)));

        const pricing = computeServerStayPricing({
          companyName: company,
          nights,
          guestsCount,
          groupPersonPrice: Number(cleanNum(data.groupPersonPrice) || 0),
          price: Number(cleanNum(data.price) || 0),
          discountType: String(data.discountType || ''),
          discountPercent: Number(cleanNum(data.discountPercent) || 0),
          discountAmount: Number(cleanNum(data.discountAmount) || 0),
          paidAmount: Number(cleanNum(data.paidAmount) || 0),
        });

        room.status = 'مشغولة';
        room.fromDate = fromDate;
        room.toDate = toDate;
        room.guestName = cleanText(data.guestName, 100);
        room.companyName = company;
        room.phone = cleanPhone(data.phone);
        room.nights = String(pricing.nights);
        room.guestsCount = String(pricing.guestsCount);
        room.groupPersonPrice = pricing.isGroup && pricing.personPrice > 0 ? String(pricing.personPrice) : '';
        room.price = pricing.nightlyRate > 0 ? String(pricing.nightlyRate) : '';
        room.discountPercent =
          !pricing.isGroup && pricing.discountPercent > 0 ? String(pricing.discountPercent) : '';
        room.discountAmount =
          !pricing.isGroup && pricing.discountAmount > 0 ? String(pricing.discountAmount) : '';
        room.totalAmount = pricing.finalTotal > 0 ? String(pricing.finalTotal) : '';
        room.paidAmount = pricing.isGroup ? '' : String(pricing.paidAmount);
        room.remainingAmount = pricing.isGroup ? '' : String(pricing.remainingAmount);
        room.notes = cleanText(data.notes, 500);
        room.paymentMethod = cleanPayMethod(data.paymentMethod, 'نقدي');
        room.lastModifiedBy = combinedModifier;

        if (data.clearReservation === true) {
          room.hasBooking = false;
          room.bookingStatus = '';
          room.bookingFrom = '';
          room.bookingTo = '';
          room.bookingCustomer = '';
          room.bookingPhone = '';
          room.bookingPrice = '';
          room.bookingBy = '';
          room.bookingPayment = 'FIB';
          room.bookingDeposit = '';
        }

        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/rooms/reservation', async (req, res, next) => {
    try {
      const sess = requireSession(req);
      const data = req.body || {};
      const rowIndex = Number(data.rowIndex);
      const result = await withLock(() => {
        const db = readDb();
        const room = db.rooms.find((r) => r.rowIndex === rowIndex);
        if (!room) throw new HttpError(404, 'تعذر العثور على الغرفة.');
        const actor = consumeTicket(sess, data.actorTicket);

        room.hasBooking = true;
        room.bookingStatus = 'محجوزة';
        room.bookingFrom = cleanDate(data.fromDate);
        room.bookingTo = cleanDate(data.toDate);
        room.bookingCustomer = cleanText(data.customerName, 100);
        room.bookingPhone = cleanPhone(data.phone);
        room.bookingPrice = String(cleanNum(data.pricePerNight) || 0);
        room.bookingBy = `${actor} (${formatTimestamp()})`;
        room.bookingPayment = cleanPayMethod(data.paymentMethod, 'FIB');
        room.bookingDeposit = String(cleanNum(data.depositAmount) || 0);

        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/rooms/reservation/cancel', async (req, res, next) => {
    try {
      const sess = requireSession(req);
      const rowIndex = Number(req.body?.rowIndex);
      const result = await withLock(() => {
        const db = readDb();
        const room = db.rooms.find((r) => r.rowIndex === rowIndex);
        if (!room) throw new HttpError(404, 'تعذر العثور على الغرفة.');

        room.hasBooking = false;
        room.bookingStatus = '';
        room.bookingFrom = '';
        room.bookingTo = '';
        room.bookingCustomer = '';
        room.bookingPhone = '';
        room.bookingPrice = '';
        room.bookingBy = '';
        room.bookingPayment = 'FIB';
        room.bookingDeposit = '';

        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/rooms/reservation/transfer', async (req, res, next) => {
    try {
      const sess = requireSession(req);
      const fromRow = Number(req.body?.fromRowIndex);
      const toRow = Number(req.body?.toRowIndex);
      if (fromRow === toRow) throw new HttpError(400, 'يرجى اختيار غرفة مصدر وغرفة وجهة مختلفتين.');

      const result = await withLock(() => {
        const db = readDb();
        const src = db.rooms.find((r) => r.rowIndex === fromRow);
        const dst = db.rooms.find((r) => r.rowIndex === toRow);
        if (!src || !dst) throw new HttpError(404, 'تعذر العثور على الغرف المختارة.');
        if (!src.hasBooking) throw new HttpError(400, 'لا يوجد حجز مثبت في الغرفة المصدر.');
        if (dst.hasBooking) throw new HttpError(400, 'الغرفة الوجهة تحتوي على حجز مسبق.');
        if (dst.status === 'تحت الصيانة') {
          throw new HttpError(400, `الغرفة الوجهة (${dst.number}) تحت الصيانة حالياً.`);
        }

        dst.hasBooking = true;
        dst.bookingStatus = 'محجوزة';
        dst.bookingFrom = src.bookingFrom;
        dst.bookingTo = src.bookingTo;
        dst.bookingCustomer = src.bookingCustomer;
        dst.bookingPhone = src.bookingPhone;
        dst.bookingPrice = src.bookingPrice;
        dst.bookingDeposit = src.bookingDeposit;
        dst.bookingPayment = src.bookingPayment;
        dst.bookingBy = `${sess.name} (نقل حجز من ${src.number} إلى ${dst.number} - ${formatTimestamp()})`;

        src.hasBooking = false;
        src.bookingStatus = '';
        src.bookingFrom = '';
        src.bookingTo = '';
        src.bookingCustomer = '';
        src.bookingPhone = '';
        src.bookingPrice = '';
        src.bookingDeposit = '';
        src.bookingBy = '';

        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/rooms/checkout', async (req, res, next) => {
    try {
      const sess = requireSession(req);
      const rowIndex = Number(req.body?.rowIndex);
      const requestedTotal = Number(req.body?.totalAmount || 0);
      const payMethod = cleanPayMethod(req.body?.paymentMethod, 'نقدي');
      const actorTicket = req.body?.actorTicket;

      const result = await withLock(() => {
        const db = readDb();
        const idx = db.rooms.findIndex((r) => r.rowIndex === rowIndex);
        if (idx === -1) throw new HttpError(404, 'تعذر العثور على الغرفة.');
        const room = db.rooms[idx];
        const actor = consumeTicket(sess, actorTicket);

        const company = String(room.companyName || '').trim();
        const nightsNum = calcNightsServer(room.fromDate, room.toDate, Number(room.nights) || 0);
        const guestsNum = Math.max(1, Math.round(Number(room.guestsCount) || 1));
        const pricing = computeServerStayPricing({
          companyName: company,
          nights: nightsNum,
          guestsCount: guestsNum,
          groupPersonPrice: Number(cleanNum(room.groupPersonPrice) || 0),
          price: Number(cleanNum(room.price) || 0),
          discountPercent: Number(cleanNum(room.discountPercent) || 0),
          discountAmount: Number(cleanNum(room.discountAmount) || 0),
          paidAmount: Number(cleanNum(room.paidAmount) || 0),
        });

        const storedTotal = Number(cleanNum(room.totalAmount) || 0);
        const computedTotal = company
          ? pricing.finalTotal > 0
            ? pricing.finalTotal
            : storedTotal
          : requestedTotal > 0
            ? Math.round(requestedTotal)
            : pricing.finalTotal > 0
              ? pricing.finalTotal
              : storedTotal;

        const discNote =
          !company && pricing.discountAmount > 0
            ? ` (بعد خصم ${pricing.discountAmount.toLocaleString()} دينار)`
            : '';

        db.archive.push({
          id: crypto.randomUUID(),
          roomNumber: room.number,
          roomType: room.type,
          beds: room.beds,
          fromDate: room.fromDate,
          toDate: room.toDate,
          guestName: room.guestName,
          companyName: company,
          phone: room.phone,
          nights: nightsNum,
          guestsCount: guestsNum,
          groupPersonPrice: company && pricing.personPrice > 0 ? pricing.personPrice : '',
          price: pricing.nightlyRate > 0 ? pricing.nightlyRate : '',
          discountPercent: !company && pricing.discountPercent > 0 ? pricing.discountPercent : '',
          discountAmount: !company && pricing.discountAmount > 0 ? pricing.discountAmount : '',
          totalAmount: computedTotal,
          paidAmount: computedTotal,
          remainingAmount: 0,
          paymentMethod: company ? 'كروب / شركة' : payMethod,
          notes: `${room.notes} ${
            company
              ? `[إخلاء نزيل كروب/شركة: ${company}]`
              : `[تمت تصفية الحساب والإخلاء - الدفع: ${payMethod}${discNote}]`
          }`.trim(),
          lastModifiedBy: room.lastModifiedBy,
          checkedOutBy: `${actor} (${formatTimestamp()})`,
          totalDisplay: company && computedTotal <= 0 ? 'حساب شركة' : computedTotal,
        });

        db.rooms[idx] = emptyCleaningFields(room);
        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/rooms/transfer-guest', async (req, res, next) => {
    try {
      const sess = requireSession(req);
      const fromRow = Number(req.body?.fromRowIndex);
      const toRow = Number(req.body?.toRowIndex);
      if (fromRow === toRow) throw new HttpError(400, 'يرجى اختيار غرفة مصدر وغرفة وجهة مختلفتين.');

      const result = await withLock(() => {
        const db = readDb();
        const srcIdx = db.rooms.findIndex((r) => r.rowIndex === fromRow);
        const dstIdx = db.rooms.findIndex((r) => r.rowIndex === toRow);
        if (srcIdx === -1 || dstIdx === -1) throw new HttpError(404, 'تعذر العثور على الغرف المختارة.');

        const src = db.rooms[srcIdx];
        const dst = db.rooms[dstIdx];
        if (src.status !== 'مشغولة') throw new HttpError(400, `الغرفة المصدر (${src.number}) ليست مشغولة حالياً.`);
        if (dst.status !== 'متاحة') {
          throw new HttpError(400, `الغرفة الوجهة (${dst.number}) ليست متاحة حالياً (${dst.status}).`);
        }

        const log = `${sess.name} (نقل نزيل من غرفة ${src.number} إلى غرفة ${dst.number} في ${formatTimestamp()})`;
        const prevHist = src.lastModifiedBy ? `${src.lastModifiedBy} ➔ ${log}` : log;

        db.rooms[dstIdx] = {
          ...dst,
          status: 'مشغولة',
          fromDate: src.fromDate,
          toDate: src.toDate,
          guestName: src.guestName,
          companyName: src.companyName,
          phone: src.phone,
          nights: src.nights,
          guestsCount: src.guestsCount,
          groupPersonPrice: src.groupPersonPrice || '',
          price: src.price,
          discountPercent: src.discountPercent || '',
          discountAmount: src.discountAmount || '',
          totalAmount: src.totalAmount || '',
          paidAmount: src.paidAmount,
          remainingAmount: src.remainingAmount,
          notes: src.notes,
          paymentMethod: src.paymentMethod,
          lastModifiedBy: prevHist,
        };
        db.rooms[srcIdx] = emptyCleaningFields(src);
        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/rooms/group-checkout', async (req, res, next) => {
    try {
      const sess = requireSession(req);
      const target = cleanText(req.body?.companyName, 100);
      if (!target) throw new HttpError(400, 'يرجى اختيار اسم الشركة أو الكروب.');

      const result = await withLock(() => {
        const db = readDb();
        const matched = db.rooms.filter(
          (r) => r.status === 'مشغولة' && String(r.companyName || '').trim() === target
        );
        if (matched.length === 0) {
          throw new HttpError(400, `لا توجد غرف مشغولة حالياً تابعة للكروب (${target}).`);
        }

        const stamp = cleanText(req.body?.checkoutStamp, 120) || `${sess.name} (إخلاء كروب ${target} في ${formatTimestamp()})`;

        for (let i = 0; i < db.rooms.length; i++) {
          const r = db.rooms[i];
          if (r.status === 'مشغولة' && String(r.companyName || '').trim() === target) {
            const nightsNum = calcNightsServer(r.fromDate, r.toDate, Number(r.nights) || 0);
            const guestsNum = Math.max(1, Math.round(Number(r.guestsCount) || 1));
            const pricing = computeServerStayPricing({
              companyName: target,
              nights: nightsNum,
              guestsCount: guestsNum,
              groupPersonPrice: Number(cleanNum(r.groupPersonPrice) || 0),
              price: Number(cleanNum(r.price) || 0),
            });
            const storedTotal = Number(cleanNum(r.totalAmount) || 0);
            const finalGroupTotal = pricing.finalTotal > 0 ? pricing.finalTotal : storedTotal;

            db.archive.push({
              id: crypto.randomUUID(),
              roomNumber: r.number,
              roomType: r.type,
              beds: r.beds,
              fromDate: r.fromDate,
              toDate: r.toDate,
              guestName: r.guestName,
              companyName: target,
              phone: r.phone,
              nights: nightsNum,
              guestsCount: guestsNum,
              groupPersonPrice: pricing.personPrice > 0 ? pricing.personPrice : '',
              price: pricing.nightlyRate > 0 ? pricing.nightlyRate : '',
              discountPercent: '',
              discountAmount: '',
              totalAmount: finalGroupTotal,
              paidAmount: finalGroupTotal,
              remainingAmount: 0,
              paymentMethod: 'كروب / شركة',
              notes: `${r.notes} [إخلاء جماعي لكروب/شركة: ${target}]`.trim(),
              lastModifiedBy: r.lastModifiedBy,
              checkedOutBy: stamp,
              totalDisplay: finalGroupTotal > 0 ? finalGroupTotal : 'حساب شركة',
            });
            db.rooms[i] = emptyCleaningFields(r);
          }
        }

        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/rooms/undo', async (req, res, next) => {
    try {
      const sess = requireSession(req);
      const payload = req.body || {};
      if (!payload.type) throw new HttpError(400, 'لا توجد عملية محفوظة للتراجع عنها.');

      const result = await withLock(() => {
        const db = readDb();
        const restoreOne = (rowIndex: number, snapshotRoom: RoomData) => {
          const idx = db.rooms.findIndex((r) => r.rowIndex === rowIndex);
          if (idx !== -1 && snapshotRoom) {
            db.rooms[idx] = normalizeStoredRoom({ ...db.rooms[idx], ...snapshotRoom, rowIndex });
          }
        };

        if (payload.type === 'room_snapshot' && payload.roomSnapshot) {
          restoreOne(Number(payload.roomSnapshot.rowIndex), payload.roomSnapshot.room);
        } else if (payload.type === 'multi_rooms_snapshot' && Array.isArray(payload.roomsList)) {
          for (const item of payload.roomsList) {
            restoreOne(Number(item.rowIndex), item.room);
          }
          if (payload.companyName && payload.checkoutStamp) {
            const comp = String(payload.companyName).trim();
            const stamp = String(payload.checkoutStamp).trim();
            db.archive = db.archive.filter(
              (a) => !(a.companyName === comp && a.checkedOutBy === stamp)
            );
          }
        }
        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Archived Company Groups list & details
  app.get('/api/archive/groups', (req, res, next) => {
    try {
      requireSession(req);
      const db = readDb();
      const map: Record<string, ArchivedGroupSummary> = {};

      for (const entry of db.archive) {
        const companyName = String(entry.companyName || '').trim();
        if (!companyName) continue;
        const checkoutDay = extractCheckoutDay(entry.checkedOutBy, entry.toDate) || '-';
        const groupKey = `${companyName}||${checkoutDay}`;
        if (!map[groupKey]) {
          map[groupKey] = {
            groupKey,
            companyName,
            checkoutDay,
            fromDate: entry.fromDate || '',
            toDate: entry.toDate || '',
            roomCount: 0,
            totalGuests: 0,
            totalAmount: 0,
          };
        }
        const g = map[groupKey];
        g.roomCount += 1;
        g.totalGuests += Number(entry.guestsCount) || 1;
        const amt =
          typeof entry.totalAmount === 'number'
            ? entry.totalAmount
            : typeof entry.paidAmount === 'number'
              ? entry.paidAmount
              : 0;
        g.totalAmount += amt;
        if (entry.fromDate && (!g.fromDate || entry.fromDate < g.fromDate)) g.fromDate = entry.fromDate;
        if (entry.toDate && (!g.toDate || entry.toDate > g.toDate)) g.toDate = entry.toDate;
      }

      const groups = Object.values(map)
        .sort((a, b) => b.checkoutDay.localeCompare(a.checkoutDay))
        .slice(0, 100);
      res.json({ groups });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/archive/groups/details', (req, res, next) => {
    try {
      requireSession(req);
      const companyName = String(req.query.companyName || '').trim();
      const checkoutDay = String(req.query.checkoutDay || '').trim();
      if (!companyName) throw new HttpError(400, 'أدخل اسم الشركة أو الكروب.');

      const db = readDb();
      const rooms: ArchivedGroupRoomDetail[] = [];

      for (const entry of db.archive) {
        if (String(entry.companyName || '').trim() !== companyName) continue;
        const entryDay = extractCheckoutDay(entry.checkedOutBy, entry.toDate) || '-';
        if (checkoutDay && entryDay !== checkoutDay) continue;

        const nights = Number(entry.nights) || calcNightsServer(entry.fromDate, entry.toDate, 0);
        const guestsCount = Number(entry.guestsCount) || 1;
        const gp = typeof entry.groupPersonPrice === 'number' ? entry.groupPersonPrice : 0;
        const nightly = typeof entry.price === 'number' ? entry.price : 0;
        const total =
          typeof entry.totalAmount === 'number'
            ? entry.totalAmount
            : typeof entry.paidAmount === 'number'
              ? entry.paidAmount
              : nights * (gp > 0 ? gp * guestsCount : nightly);

        rooms.push({
          number: entry.roomNumber,
          type: entry.roomType,
          guestName: entry.guestName,
          phone: entry.phone,
          fromDate: entry.fromDate,
          toDate: entry.toDate,
          nights,
          guestsCount,
          groupPersonPrice: gp,
          price: nightly,
          totalAmount: total,
        });
      }

      rooms.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
      res.json({ companyName, checkoutDay, rooms });
    } catch (err) {
      next(err);
    }
  });

  // Admin Revenue & Cashbox Report
  app.get('/api/reports/checkouts', (req, res, next) => {
    try {
      requireAdmin(req);
      const fromStr = cleanDate(req.query.from);
      const toStr = cleanDate(req.query.to);
      if (!fromStr || !toStr) throw new HttpError(400, 'صيغة التاريخ غير صالحة.');

      const db = readDb();
      const stats: Record<string, { room: string; count: number; totalAmount: number }> = {};
      for (const r of db.rooms) {
        if (r.number && !stats[r.number]) {
          stats[r.number] = { room: r.number, count: 0, totalAmount: 0 };
        }
      }

      const paymentSummary: Record<string, number> = {
        نقدي: 0,
        FIB: 0,
        Zaincash: 0,
        Fastpay: 0,
        Qcard: 0,
        'كروب / شركة': 0,
      };
      let grandTotalCount = 0;
      let grandTotalAmount = 0;

      for (const entry of db.archive) {
        const d = extractCheckoutDay(entry.checkedOutBy, entry.toDate);
        if (!entry.roomNumber || !d || d < fromStr || d > toStr) continue;
        const amount =
          typeof entry.paidAmount === 'number'
            ? entry.paidAmount
            : typeof entry.totalAmount === 'number'
              ? entry.totalAmount
              : 0;
        if (!stats[entry.roomNumber]) {
          stats[entry.roomNumber] = { room: entry.roomNumber, count: 0, totalAmount: 0 };
        }
        stats[entry.roomNumber].count += 1;
        stats[entry.roomNumber].totalAmount += amount;
        grandTotalCount += 1;
        grandTotalAmount += amount;

        if (amount > 0) {
          const pmKey = entry.companyName
            ? 'كروب / شركة'
            : cleanPayMethod(entry.paymentMethod, 'نقدي');
          paymentSummary[pmKey] = (paymentSummary[pmKey] || 0) + amount;
        }
      }

      const activeAdvanceSummary: Record<string, number> = {
        نقدي: 0,
        FIB: 0,
        Zaincash: 0,
        Fastpay: 0,
        Qcard: 0,
      };
      let activeAdvanceTotal = 0;

      for (const r of db.rooms) {
        if (r.status !== 'مشغولة' || String(r.companyName || '').trim()) continue;
        const inDay = cleanDate(r.fromDate);
        if (!inDay || inDay < fromStr || inDay > toStr) continue;
        const paid = Math.max(0, Math.round(Number(cleanNum(r.paidAmount) || 0)));
        if (paid > 0) {
          const pm = cleanPayMethod(r.paymentMethod, 'نقدي');
          activeAdvanceSummary[pm] = (activeAdvanceSummary[pm] || 0) + paid;
          activeAdvanceTotal += paid;
        }
      }

      const rooms = Object.values(stats).sort((a, b) =>
        a.room.localeCompare(b.room, undefined, { numeric: true })
      );
      res.json({
        rooms,
        grandTotalCount,
        grandTotalAmount,
        paymentSummary,
        activeAdvanceSummary,
        activeAdvanceTotal,
      });
    } catch (err) {
      next(err);
    }
  });

  // Google Play / TWA Config (Admin)
  app.post('/api/admin/play-config', async (req, res, next) => {
    try {
      const sess = requireAdmin(req);
      const pkg = cleanText(req.body?.packageName, 120);
      if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(pkg)) {
        throw new HttpError(400, 'صيغة معرف الحزمة (Package Name) غير صالحة، مثال: com.rtm.hotel');
      }
      const rawFingerprints = Array.isArray(req.body?.sha256Fingerprints)
        ? req.body.sha256Fingerprints
        : String(req.body?.sha256Fingerprints || '')
            .split(/[\n,]+/)
            .map((s) => s.trim())
            .filter(Boolean);

      for (const fp of rawFingerprints) {
        if (!/^([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/.test(fp)) {
          throw new HttpError(400, `بصمة SHA-256 غير صالحة: ${fp}`);
        }
      }

      const result = await withLock(() => {
        const db = readDb();
        db.playConfig = {
          packageName: pkg,
          sha256Fingerprints: rawFingerprints.map((f: string) => f.toUpperCase()),
          appName: cleanText(req.body?.appName, 50) || db.hotelName || 'rTm لإدارة الفنادق',
          shortName: cleanText(req.body?.shortName, 12) || 'rTm',
          versionName: cleanText(req.body?.versionName, 20) || '1.0.0',
        };
        writeDbAtomic(db);
        return buildAppState(db, sess);
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Developer & License Portal
  app.get('/api/dev/status', (_req, res) => {
    const db = readDb();
    res.json({
      configured: isDevConfigured(db),
      envControlled: Boolean(String(process.env.DEV_PASSWORD || '').trim()),
    });
  });

  app.post('/api/dev/claim', async (req, res, next) => {
    try {
      const newPass = String(req.body?.password || '').trim();
      if (newPass.length < 4) {
        throw new HttpError(400, 'رمز المطور يجب أن يكون 4 رموز فأكثر.');
      }
      await withLock(() => {
        const db = readDb();
        if (isDevConfigured(db)) {
          throw new HttpError(409, 'رمز المطور مضبوط مسبقاً.');
        }
        db.devPasswordHash = hashPassword(newPass);
        writeDbAtomic(db);
      });
      res.json({ success: true, message: 'تم تعيين رمز المطور وحمايته بنجاح.' });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/dev/access', (req, res, next) => {
    try {
      assertNotLocked('dev', MAX_FAILS);
      const db = readDb();
      if (!isDevConfigured(db)) {
        return res.status(400).json({ success: false, needsClaim: true, message: 'لم يتم تعيين رمز المطور بعد.' });
      }
      if (!verifyDeveloperPasscode(db, String(req.body?.devPass || ''))) {
        registerFail(['dev']);
        return res.status(401).json({ success: false, message: 'رمز المطور غير صحيح!' });
      }
      clearFails('dev');
      const lic = checkLicense(db);
      res.json({
        success: true,
        expiryDate: db.license.expiryDate,
        isActive: lic.active,
        playConfig: db.playConfig,
        message: 'تم التحقق بنجاح. يمكنك تعديل فترة التشغيل وإعدادات Google Play.',
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/dev/expiry', async (req, res, next) => {
    try {
      assertNotLocked('dev', MAX_FAILS);
      const devPass = String(req.body?.devPassword || '');
      const newExpiryDate = req.body?.newExpiryDate ? cleanDate(req.body.newExpiryDate) : '';
      const isActive = req.body?.isActive !== false;

      if (req.body?.newExpiryDate && !newExpiryDate) {
        throw new HttpError(400, 'صيغة التاريخ غير صالحة.');
      }

      await withLock(() => {
        const db = readDb();
        if (!verifyDeveloperPasscode(db, devPass)) {
          registerFail(['dev']);
          throw new HttpError(401, 'رمز المطور غير صحيح!');
        }
        clearFails('dev');
        db.license = {
          active: isActive,
          expiryDate: newExpiryDate,
        };
        writeDbAtomic(db);
      });
      res.json({
        success: true,
        message: 'تم تحديث إعدادات الترخيص والتشغيل بنجاح!',
      });
    } catch (err) {
      next(err);
    }
  });

  // Error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    const msg = err instanceof Error ? err.message : 'خطأ داخلي في الخادم.';
    return res.status(500).json({ error: msg });
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware or production static
  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) return next();
          const code = transformed.code
            .replace('await wsTransport.connect(handlers);', 'return;')
            .replace(
              'ws.send(JSON.stringify(data));',
              'if (ws && ws.readyState === 1) ws.send(JSON.stringify(data));'
            );
          res.type('application/javascript').send(code);
        } catch (err) {
          next(err);
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`rTm Hotel Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
