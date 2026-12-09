import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import type {
  AdminArchiveRecord,
  AdminFirebaseDataResponse,
  AppStateResponse,
  ArchivedGroupDetails,
  ArchivedGroupRoomDetail,
  ArchivedGroupSummary,
  ArchiveRecord,
  AuditLogCategory,
  AuditLogRecord,
  CheckoutReportResponse,
  EmployeePublic,
  KnownGuest,
  PaymentMethod,
  PlayStoreConfig,
  PublicRoomData,
  PublicStateResponse,
  RoomData,
  RoomStatus,
  RoomType,
  UndoSnapshotPayload,
  UserRole,
} from '../types';
import { generateSafeId, hashPin, verifyPin } from './crypto';
import {
  auth,
  db,
  firebaseProjectMeta,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  signInWithGoogle,
  signOutGoogle,
  waitForAuthReady,
} from './firebase';
import {
  calcNightsBetweenDates,
  collectHotelUniquePhones,
  computeStayPricing,
  convertLocalizedDigits,
  normalizeBedsFormula,
  normalizeMapUrl,
  normalizePaymentMethod,
  PROGRAM_ICON_URL,
} from './utils';

const DEFAULT_PLAY_CONFIG: PlayStoreConfig = {
  packageName: 'com.rtm.hotel',
  sha256Fingerprints: [],
  appName: 'rTm لإدارة الفنادق',
  shortName: 'rTm',
  versionName: '1.0.0',
};

const PAY_METHODS: PaymentMethod[] = ['نقدي', 'FIB', 'Zaincash', 'Fastpay', 'Qcard'];
const ROOM_TYPES: RoomType[] = [
  'مفردة',
  'مزدوجة',
  'ثلاثية',
  'رباعية',
  'غرفة وصالة',
  'غرفتين وصالة',
  'VIP',
];

const SESSION_TTL_MS = 6 * 60 * 60 * 1000;
const TICKET_TTL_MS = 10 * 60 * 1000;
const INITIAL_TRIAL_DAYS = 15;
const MANDATORY_DEV_PASSWORD = 'mmrrmt83';

function getIsoDateDaysFromNow(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface HotelSession {
  token: string;
  hotelId: string;
  role: UserRole;
  name: string;
  expiresAt: number;
}

interface ActorTicket {
  actorName: string;
  expiresAt: number;
}

interface HotelPublicDoc {
  isSetup: boolean;
  isExpired: boolean;
  isActivated: boolean;
  expiryMessage: string;
  hotelName: string;
  hotelPhone: string;
  hotelPhone1: string;
  hotelPhone2: string;
  hotelPhone3: string;
  hotelAddress: string;
  hotelEmail: string;
  hotelMapUrl: string;
  hotelLogo: string;
  hotelBarcode: string;
  hotelLocationQr: string;
  carouselTexts: string[];
  carouselImages: string[];
  employeeNames: string[];
  ownerUid: string;
  nextRowCounter: number;
  updatedAt?: Timestamp;
}

interface HotelPrivateDoc {
  adminPasswordHash: string;
  devPasswordHash: string;
  licenseActive: boolean;
  licenseExpiryDate: string;
  playConfig: PlayStoreConfig;
  ownerUid: string;
  updatedAt?: Timestamp;
}

interface EmployeeDoc {
  id: string;
  name: string;
  passwordHash: string;
  ownerUid: string;
}

interface RoomDoc extends RoomData {
  ownerUid: string;
}

interface ArchiveDoc {
  id: string;
  roomNumber: string;
  roomType: string;
  beds: string;
  fromDate: string;
  toDate: string;
  guestName: string;
  companyName: string;
  phone: string;
  nights: number;
  guestsCount: number;
  groupPersonPrice: number;
  price: number;
  discountPercent: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentMethod: string;
  notes: string;
  lastModifiedBy: string;
  checkedOutBy: string;
  totalDisplay: string;
  checkoutDay: string;
  ownerUid: string;
}

interface AuditLogDoc {
  id: string;
  action: string;
  category: AuditLogCategory;
  actorName: string;
  actorRole: UserRole;
  actorUid: string;
  target: string;
  details: string;
  timestampDisplay: string;
  ownerUid: string;
}

const HOTEL_ID_STORAGE_KEY = 'rtm_active_hotel_id';

let activeSession: HotelSession | null = null;
const actorTickets = new Map<string, ActorTicket>();
const mediaCache = new Map<string, string>();
let sessionExpiredHandler: (() => void) | null = null;
let cachedHotelId = '';
let cachedOwnerUid = '';

function isValidTenantId(v: unknown): v is string {
  return typeof v === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
}

function readHotelIdFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const val = new URLSearchParams(window.location.search).get('hotel') || '';
    if (isValidTenantId(val)) return val;
    const pathMatch = window.location.pathname.match(/^\/(?:h|hotel)\/([a-zA-Z0-9_-]{1,128})\/?$/);
    if (pathMatch && isValidTenantId(pathMatch[1])) return pathMatch[1];
    return '';
  } catch {
    return '';
  }
}

export function clearHotelFromBrowserUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has('hotel')) {
      url.searchParams.delete('hotel');
      changed = true;
    }
    if (/^\/(?:h|hotel)\/[a-zA-Z0-9_-]{1,128}\/?$/.test(url.pathname)) {
      url.pathname = '/';
      changed = true;
    }
    if (changed) {
      const next = url.pathname + (url.search ? url.search : '') + (url.hash || '');
      window.history.replaceState(null, '', next || '/');
    }
  } catch {
    // ignore history errors
  }
}

export function resetActiveHotelSelection(): void {
  clearActiveSessionToken();
  clearSavedHotelId();
  clearHotelFromBrowserUrl();
}

function saveActiveHotelId(hotelId: string): void {
  if (typeof window === 'undefined' || !isValidTenantId(hotelId)) return;
  try {
    localStorage.setItem(HOTEL_ID_STORAGE_KEY, hotelId);
  } catch {
    // ignore storage errors
  }
}

function clearSavedHotelId(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(HOTEL_ID_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function buildHotelWebUrl(hotelId: string): string {
  if (!hotelId || typeof window === 'undefined' || !window.location.origin) return '';
  return `${window.location.origin}/?hotel=${encodeURIComponent(hotelId)}`;
}

function hotelRootRef(hotelId: string) {
  return doc(db, 'hotels', hotelId);
}

function hotelPublicRef(hotelId: string) {
  return doc(db, 'hotels', hotelId, 'config', 'public');
}

function hotelPrivateRef(hotelId: string) {
  return doc(db, 'hotels', hotelId, 'config', 'private');
}

function hotelStaffRef(hotelId: string, uid: string) {
  return doc(db, 'hotels', hotelId, 'hotel_staff', uid);
}

function hotelColRef(hotelId: string, colName: string) {
  return collection(db, 'hotels', hotelId, colName);
}

function hotelSubDocRef(hotelId: string, colName: string, docId: string) {
  return doc(db, 'hotels', hotelId, colName, docId);
}

export function setFirestoreSessionExpiredHandler(cb: () => void) {
  sessionExpiredHandler = cb;
}

export function getActiveSessionToken(): string {
  return activeSession?.token || '';
}

export function setActiveSessionToken(_token: string) {
  // Managed internally by firestoreHotel
}

export function clearActiveSessionToken() {
  activeSession = null;
  actorTickets.clear();
  cachedHotelId = '';
  cachedOwnerUid = '';
  cachedArchiveState = null;
}

/* ==================== Sanitizers (matching blueprint bounds) ==================== */

function cleanText(v: unknown, max = 300): string {
  const s = String(v ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .replace(/^[=+\-@\s]+/, '');
  return s.length > max ? s.slice(0, max) : s;
}

function cleanPhone(v: unknown): string {
  return convertLocalizedDigits(String(v ?? ''))
    .replace(/[^\d+]/g, '')
    .slice(0, 24);
}

function cleanEmail(v: unknown): string {
  const s = String(v ?? '').trim();
  if (!s) return '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(s) ? s.slice(0, 120) : '';
}

function cleanDate(v: unknown): string {
  const s = convertLocalizedDigits(String(v ?? '')).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

function cleanNum(v: unknown): number {
  if (v === '' || v === null || v === undefined) return 0;
  const n = Number(
    convertLocalizedDigits(String(v))
      .replace(/,/g, '')
      .replace(/[^\d.-]/g, '')
  );
  return Number.isNaN(n) ? 0 : n;
}

function cleanPayMethod(v: unknown, fallback: PaymentMethod): PaymentMethod {
  return normalizePaymentMethod(String(v ?? ''), fallback);
}

function formatTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function extractCheckoutDay(checkedOutBy: string, toDateFallback: string): string {
  const m = String(checkedOutBy || '').match(/(\d{4}-\d{2}-\d{2})/);
  if (m && cleanDate(m[1])) return m[1];
  return cleanDate(toDateFallback);
}

function cleanExternalOrRefUrl(v: unknown): string {
  const raw = String(v ?? '').trim();
  if (!raw) return '';
  if (raw.startsWith('media:')) return raw.slice(0, 200);
  if (raw.startsWith('/')) return raw.slice(0, 800);
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 800);
    }
  } catch {
    return '';
  }
  return '';
}

function requireHotelSession(): HotelSession {
  if (!activeSession || Date.now() > activeSession.expiresAt || !auth.currentUser) {
    activeSession = null;
    if (sessionExpiredHandler) sessionExpiredHandler();
    throw new Error('SESSION_EXPIRED');
  }
  activeSession.expiresAt = Date.now() + SESSION_TTL_MS;
  return activeSession;
}

function requireAdminSession(): HotelSession {
  const sess = requireHotelSession();
  if (sess.role !== 'ADMIN') {
    throw new Error('هذه العملية متاحة للمدير فقط.');
  }
  return sess;
}

function createActorTicket(actorName: string): string {
  const id = generateSafeId('tkt');
  actorTickets.set(id, {
    actorName,
    expiresAt: Date.now() + TICKET_TTL_MS,
  });
  return id;
}

function consumeActorTicket(sess: HotelSession, ticket?: string): string {
  if (!ticket) return sess.name;
  const rec = actorTickets.get(String(ticket));
  actorTickets.delete(String(ticket));
  if (!rec || Date.now() > rec.expiresAt) {
    throw new Error('انتهت صلاحية اعتماد الهوية. أعد إدخال الرمز السري.');
  }
  return rec.actorName;
}

/* ==================== Media Reference Storage ==================== */

async function persistMediaIfDataUrl(
  value: string,
  scope: 'public' | 'private',
  hotelId: string,
  ownerUid: string
): Promise<string> {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.startsWith('media:')) return raw.slice(0, 200);
  if (raw.startsWith('/') || raw.startsWith('https://') || raw.startsWith('http://')) {
    return raw.slice(0, 800);
  }
  if (!raw.startsWith('data:image/')) return '';
  if (raw.length > 395000) {
    throw new Error('حجم الصورة كبير جداً. يرجى اختيار صورة أصغر.');
  }

  const mediaId = generateSafeId('med');
  const path = `hotels/${hotelId}/hotel_media/${mediaId}`;
  try {
    await setDoc(hotelSubDocRef(hotelId, 'hotel_media', mediaId), {
      id: mediaId,
      scope,
      dataUrl: raw,
      ownerUid,
      createdAt: serverTimestamp(),
    });
    mediaCache.set(`${hotelId}::${mediaId}`, raw);
    return `media:${mediaId}`;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

async function resolveMediaRef(refOrUrl: string, hotelId: string): Promise<string> {
  const raw = String(refOrUrl || '').trim();
  if (!raw) return '';
  if (!raw.startsWith('media:')) return raw;
  const mediaId = raw.slice(6).trim();
  if (!mediaId || !hotelId) return '';
  const cacheKey = `${hotelId}::${mediaId}`;
  const cached = mediaCache.get(cacheKey);
  if (cached) return cached;

  try {
    const snap = await getDoc(hotelSubDocRef(hotelId, 'hotel_media', mediaId));
    if (!snap.exists()) return '';
    const dataUrl = String(snap.data().dataUrl || '');
    if (dataUrl) mediaCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    return '';
  }
}

async function resolveMediaList(items: string[], hotelId: string): Promise<string[]> {
  if (!Array.isArray(items) || items.length === 0) return [];
  const resolved = await Promise.all(items.map((it) => resolveMediaRef(it, hotelId)));
  return resolved.filter(Boolean);
}

/* ==================== Auth & User Sync ==================== */

async function ensureUserProfile(uid: string, email: string, displayName: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        email: cleanText(email, 160),
        displayName: cleanText(displayName || email, 120),
        hotelId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email: cleanText(email, 160),
        displayName: cleanText(displayName || email, 120),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function resolveActiveHotelId(providedHotelId?: string): Promise<string> {
  if (isValidTenantId(providedHotelId)) {
    cachedHotelId = providedHotelId;
    return providedHotelId;
  }

  const urlHotelId = readHotelIdFromUrl();
  if (urlHotelId) {
    cachedHotelId = urlHotelId;
    saveActiveHotelId(urlHotelId);
    return urlHotelId;
  }

  if (cachedHotelId) return cachedHotelId;

  const user = await waitForAuthReady();
  if (!user) return '';

  try {
    const ownSnap = await getDoc(hotelPublicRef(user.uid));
    if (ownSnap.exists() && (ownSnap.data() as HotelPublicDoc).isSetup) {
      cachedHotelId = user.uid;
      cachedOwnerUid = user.uid;
      saveActiveHotelId(user.uid);
      return user.uid;
    }
  } catch {
    // ignore and check user profile mapping
  }

  try {
    const userSnap = await getDoc(doc(db, 'users', user.uid));
    if (userSnap.exists()) {
      const candidate = String(userSnap.data().hotelId || '').trim();
      if (isValidTenantId(candidate)) {
        const pubSnap = await getDoc(hotelPublicRef(candidate));
        if (pubSnap.exists() && (pubSnap.data() as HotelPublicDoc).isSetup) {
          cachedHotelId = candidate;
          saveActiveHotelId(candidate);
          return candidate;
        }
      }
    }
  } catch {
    // ignore lookup issues
  }

  return '';
}

async function requireActiveHotelId(providedHotelId?: string): Promise<string> {
  const hotelId = await resolveActiveHotelId(providedHotelId);
  if (!hotelId) {
    throw new Error('لم يتم اختيار أو إعداد الفندق بعد.');
  }
  return hotelId;
}

export async function getCurrentGoogleAuthStatus(): Promise<{
  signedIn: boolean;
  uid: string;
  email: string;
  displayName: string;
  authorized: boolean;
}> {
  const user = await waitForAuthReady();
  if (!user) {
    return { signedIn: false, uid: '', email: '', displayName: '', authorized: false };
  }
  const authorized = await isCurrentUserAuthorizedStaff();
  return {
    signedIn: true,
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email || '',
    authorized,
  };
}

export async function ensureGoogleSignedIn(): Promise<{
  uid: string;
  email: string;
  displayName: string;
}> {
  let user = await waitForAuthReady();
  if (!user) {
    user = await signInWithGoogle();
  }
  if (!user.emailVerified) {
    throw new Error('يجب أن يكون حساب Google موثّق البريد الإلكتروني.');
  }
  await ensureUserProfile(user.uid, user.email || '', user.displayName || '');
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email || '',
  };
}

export async function switchGoogleAccount(): Promise<{
  uid: string;
  email: string;
  displayName: string;
  authorized: boolean;
}> {
  clearActiveSessionToken();
  clearSavedHotelId();
  clearHotelFromBrowserUrl();
  const user = await signInWithGoogle();
  if (user.emailVerified) {
    await ensureUserProfile(user.uid, user.email || '', user.displayName || '');
  }
  const authorized = await isCurrentUserAuthorizedStaff();
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email || '',
    authorized,
  };
}

export async function isCurrentUserAuthorizedStaff(providedHotelId?: string): Promise<boolean> {
  if (!isFirebaseConfigured) return false;
  const user = await waitForAuthReady();
  if (!user || !user.emailVerified) return false;

  const hotelId = await resolveActiveHotelId(providedHotelId);
  if (!hotelId) return false;

  if (hotelId === user.uid) {
    try {
      const pub = await readHotelPublicDoc(hotelId);
      if (pub?.isSetup && pub.ownerUid === user.uid) return true;
    } catch {
      // ignore
    }
  }

  try {
    const rootSnap = await getDoc(hotelRootRef(hotelId));
    if (rootSnap.exists() && rootSnap.data().ownerUid === user.uid) return true;
  } catch {
    // ignore
  }

  try {
    const staffSnap = await getDoc(hotelStaffRef(hotelId, user.uid));
    if (staffSnap.exists()) return true;
  } catch {
    // ignore
  }

  try {
    const pub = await readHotelPublicDoc(hotelId);
    if (pub?.isSetup && pub.ownerUid === user.uid) return true;
  } catch {
    // ignore
  }

  return false;
}

/* ==================== Firestore Readers ==================== */

async function resolveHotelOwnerUid(providedHotelId?: string): Promise<string> {
  const hotelId = await requireActiveHotelId(providedHotelId);
  if (cachedOwnerUid && cachedHotelId === hotelId) return cachedOwnerUid;
  const pub = await readHotelPublicDoc(hotelId);
  if (!pub || !pub.ownerUid) {
    throw new Error('النظام غير مهيّأ بعد.');
  }
  cachedOwnerUid = pub.ownerUid;
  return cachedOwnerUid;
}

async function readHotelPublicDoc(providedHotelId?: string): Promise<HotelPublicDoc | null> {
  const hotelId = await resolveActiveHotelId(providedHotelId);
  if (!hotelId) return null;
  const path = `hotels/${hotelId}/config/public`;
  try {
    const snap = await getDoc(hotelPublicRef(hotelId));
    if (!snap.exists()) return null;
    const data = snap.data() as HotelPublicDoc;
    if (data.isSetup && data.ownerUid) {
      cachedHotelId = hotelId;
      cachedOwnerUid = data.ownerUid;
    }
    return data;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

async function readHotelPrivateDoc(providedHotelId?: string): Promise<HotelPrivateDoc> {
  const hotelId = await requireActiveHotelId(providedHotelId);
  const path = `hotels/${hotelId}/config/private`;
  try {
    const snap = await getDoc(hotelPrivateRef(hotelId));
    if (!snap.exists()) {
      throw new Error('لم يتم العثور على إعدادات الأمان الخاصة بالفندق.');
    }
    return snap.data() as HotelPrivateDoc;
  } catch (err) {
    if (err instanceof Error && err.message.includes('لم يتم العثور')) throw err;
    handleFirestoreError(err, OperationType.GET, path);
  }
}

async function readEmployeesDocs(providedHotelId?: string): Promise<EmployeeDoc[]> {
  const hotelId = await requireActiveHotelId(providedHotelId);
  const resolvedOwner = await resolveHotelOwnerUid(hotelId);
  const path = `hotels/${hotelId}/employees`;
  try {
    const q = query(
      hotelColRef(hotelId, 'employees'),
      where('ownerUid', '==', resolvedOwner),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as EmployeeDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function readRoomsDocs(providedHotelId?: string): Promise<RoomDoc[]> {
  const hotelId = await requireActiveHotelId(providedHotelId);
  const resolvedOwner = await resolveHotelOwnerUid(hotelId);
  const path = `hotels/${hotelId}/rooms`;
  try {
    const q = query(
      hotelColRef(hotelId, 'rooms'),
      where('ownerUid', '==', resolvedOwner),
      limit(200)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as RoomDoc);
    list.sort((a, b) => Number(a.rowIndex) - Number(b.rowIndex));
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

const ARCHIVE_CACHE_TTL_MS = 60 * 1000;
let cachedArchiveState: { hotelId: string; ownerUid: string; fetchedAt: number; docs: ArchiveDoc[] } | null = null;

function invalidateArchiveCache() {
  cachedArchiveState = null;
}

async function readArchiveDocs(providedHotelId?: string, forceRefresh = false): Promise<ArchiveDoc[]> {
  const hotelId = await requireActiveHotelId(providedHotelId);
  const resolvedOwner = await resolveHotelOwnerUid(hotelId);
  if (
    !forceRefresh &&
    cachedArchiveState &&
    cachedArchiveState.hotelId === hotelId &&
    cachedArchiveState.ownerUid === resolvedOwner &&
    Date.now() - cachedArchiveState.fetchedAt < ARCHIVE_CACHE_TTL_MS
  ) {
    return cachedArchiveState.docs;
  }
  const path = `hotels/${hotelId}/archive`;
  try {
    const q = query(
      hotelColRef(hotelId, 'archive'),
      where('ownerUid', '==', resolvedOwner),
      limit(500)
    );
    const snap = await getDocs(q);
    const docs = snap.docs.map((d) => d.data() as ArchiveDoc);
    cachedArchiveState = { hotelId, ownerUid: resolvedOwner, fetchedAt: Date.now(), docs };
    return docs;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function recordAuditLog(params: {
  action: string;
  category: AuditLogCategory;
  actorName: string;
  actorRole: UserRole;
  target: string;
  details: string;
  hotelId?: string;
  ownerUid?: string;
}): Promise<void> {
  try {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const hotelId = await requireActiveHotelId(params.hotelId);
    const ownerUid = params.ownerUid || (await resolveHotelOwnerUid(hotelId));
    const logId = generateSafeId('log');
    await setDoc(hotelSubDocRef(hotelId, 'audit_logs', logId), {
      id: logId,
      action: cleanText(params.action, 60) || 'عملية',
      category: params.category,
      actorName: cleanText(params.actorName, 80) || 'System',
      actorRole: params.actorRole,
      actorUid: uid,
      target: cleanText(params.target, 120),
      details: cleanText(params.details, 600),
      timestampDisplay: formatTimestamp(),
      ownerUid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

async function readAuditLogsDocs(providedHotelId?: string): Promise<AuditLogDoc[]> {
  const hotelId = await requireActiveHotelId(providedHotelId);
  const resolvedOwner = await resolveHotelOwnerUid(hotelId);
  const path = `hotels/${hotelId}/audit_logs`;
  try {
    const q = query(
      hotelColRef(hotelId, 'audit_logs'),
      where('ownerUid', '==', resolvedOwner),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AuditLogDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

function parseTrackingToken(token: string): { actorName: string; details: string; timestampDisplay: string } {
  const trimmed = String(token || '').trim();
  const tsMatch = trimmed.match(/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})/);
  const timestampDisplay = tsMatch ? tsMatch[1] : '';
  const parenIdx = trimmed.indexOf('(');
  const actorName = parenIdx > 0 ? trimmed.slice(0, parenIdx).trim() : 'النظام';
  const details = parenIdx >= 0 ? trimmed.slice(parenIdx).replace(/^\(|\)$/g, '').trim() : trimmed;
  return { actorName: actorName || 'النظام', details, timestampDisplay };
}

function checkLicenseEffective(
  pub: HotelPublicDoc,
  priv?: HotelPrivateDoc | null
): { expired: boolean; active: boolean; message?: string } {
  if (!pub.isSetup) return { expired: false, active: true };

  if (priv) {
    if (!priv.licenseActive) {
      return {
        expired: true,
        active: false,
        message: 'انتهت صلاحية تفعيل النظام أو تم إيقافه. يرجى مراجعة المطور لتجديد الترخيص.',
      };
    }
    if (priv.licenseExpiryDate) {
      const exp = new Date(`${priv.licenseExpiryDate}T23:59:59.999`);
      if (!Number.isNaN(exp.getTime()) && Date.now() > exp.getTime()) {
        return {
          expired: true,
          active: false,
          message: 'انتهت صلاحية تفعيل النظام. يرجى مراجعة المطور لتجديد الترخيص.',
        };
      }
    }
    return { expired: false, active: true };
  }

  if (pub.isExpired || !pub.isActivated) {
    return {
      expired: true,
      active: false,
      message: pub.expiryMessage || 'انتهت صلاحية تفعيل النظام. يرجى مراجعة المطور لتجديد الترخيص.',
    };
  }
  return { expired: false, active: true };
}

async function syncHotelPublicLicenseIfOwner(
  hotelId: string,
  userUid: string | undefined,
  pub: HotelPublicDoc,
  lic: { expired: boolean; active: boolean; message?: string }
): Promise<HotelPublicDoc> {
  if (!userUid || userUid !== pub.ownerUid) return pub;

  const expectedExpired = lic.expired;
  const expectedActivated = !lic.expired;
  const expectedMsg = lic.expired
    ? lic.message || 'انتهت صلاحية تفعيل النظام. يرجى مراجعة المطور لتجديد الترخيص.'
    : '';

  const needsSync =
    pub.isExpired !== expectedExpired ||
    pub.isActivated !== expectedActivated ||
    (!expectedExpired && Boolean(pub.expiryMessage));

  if (!needsSync) return pub;

  try {
    await updateDoc(hotelPublicRef(hotelId), {
      isExpired: expectedExpired,
      isActivated: expectedActivated,
      expiryMessage: expectedMsg,
      updatedAt: serverTimestamp(),
    });
    return {
      ...pub,
      isExpired: expectedExpired,
      isActivated: expectedActivated,
      expiryMessage: expectedMsg,
    };
  } catch {
    return pub;
  }
}

function collectKnownGuests(rooms: RoomDoc[], archive: ArchiveDoc[]): KnownGuest[] {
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

  for (let i = archive.length - 1; i >= 0 && out.length < 150; i--) {
    const a = archive[i];
    pushItem(a.guestName, a.phone, a.companyName);
  }
  for (const r of rooms) {
    if (out.length >= 150) break;
    if (r.guestName || r.phone) pushItem(r.guestName, r.phone, r.companyName);
    if (out.length >= 150) break;
    if (r.hasBooking && (r.bookingCustomer || r.bookingPhone)) {
      pushItem(r.bookingCustomer, r.bookingPhone, '');
    }
  }
  return out;
}

async function buildResolvedBrand(pub: HotelPublicDoc, hotelId: string) {
  const [resolvedLogo, resolvedBarcode, resolvedCarousel] = await Promise.all([
    resolveMediaRef(pub.hotelLogo || PROGRAM_ICON_URL, hotelId),
    resolveMediaRef(pub.hotelBarcode || '', hotelId),
    resolveMediaList(pub.carouselImages || [], hotelId),
  ]);

  const effectiveLogo =
    !resolvedLogo ||
    resolvedLogo === '/pwa-192x192.png' ||
    resolvedLogo === 'https://i.imgur.com/vunp4Ja.jpeg'
      ? PROGRAM_ICON_URL
      : resolvedLogo;

  const hasCustomLogo = Boolean(
    effectiveLogo &&
      effectiveLogo !== PROGRAM_ICON_URL &&
      effectiveLogo !== '/pwa-192x192.png' &&
      effectiveLogo !== 'https://i.imgur.com/vunp4Ja.jpeg'
  );

  return {
    hotelName: pub.hotelName,
    hotelPhone: pub.hotelPhone,
    hotelPhone1: pub.hotelPhone1,
    hotelPhone2: pub.hotelPhone2,
    hotelPhone3: pub.hotelPhone3,
    hotelPhones: collectHotelUniquePhones(pub),
    hotelAddress: pub.hotelAddress,
    hotelEmail: pub.hotelEmail,
    hotelMapUrl: pub.hotelMapUrl,
    hotelLogo: effectiveLogo,
    appIcon: PROGRAM_ICON_URL,
    hotelBarcode: resolvedBarcode,
    hotelLocationQr: pub.hotelLocationQr || '',
    hasCustomLogo,
    hasCustomBarcode: Boolean(resolvedBarcode),
    hasLocationQr: Boolean(pub.hotelLocationQr),
    carouselImages: resolvedCarousel,
  };
}

async function buildFullAppState(sess: HotelSession): Promise<AppStateResponse> {
  const hotelId = sess.hotelId;
  const [pub, priv] = await Promise.all([
    readHotelPublicDoc(hotelId),
    readHotelPrivateDoc(hotelId),
  ]);

  if (!pub || !pub.isSetup) {
    throw new Error('النظام غير مهيّأ بعد.');
  }

  cachedHotelId = hotelId;
  cachedOwnerUid = pub.ownerUid;
  const [empDocs, roomDocs, archiveDocs] = await Promise.all([
    readEmployeesDocs(hotelId),
    readRoomsDocs(hotelId),
    readArchiveDocs(hotelId),
  ]);

  const lic = checkLicenseEffective(pub, priv);
  const syncedPub = await syncHotelPublicLicenseIfOwner(
    hotelId,
    auth.currentUser?.emailVerified ? auth.currentUser.uid : undefined,
    pub,
    lic
  );
  const brand = await buildResolvedBrand(syncedPub, hotelId);

  if (lic.expired) {
    return {
      isSetup: true,
      hotelId,
      isExpired: true,
      isActivated: false,
      licenseActive: priv?.licenseActive ?? false,
      licenseExpiryDate: priv?.licenseExpiryDate || '',
      message: lic.message,
      ...brand,
      carouselTexts: [],
      carouselImages: [],
      employees: [],
      rooms: [],
      appWebUrl: buildHotelWebUrl(hotelId),
    };
  }

  const resolvedRooms: RoomData[] = await Promise.all(
    roomDocs.map(async (r) => {
      const imgs = await resolveMediaList(r.images || [], hotelId);
      return {
        id: r.id,
        rowIndex: r.rowIndex,
        number: r.number,
        type: r.type,
        beds: r.beds,
        status: r.status,
        fromDate: r.fromDate,
        toDate: r.toDate,
        guestName: r.guestName,
        companyName: r.companyName,
        phone: r.phone,
        nights: r.nights,
        guestsCount: r.guestsCount,
        price: r.price,
        discountPercent: r.discountPercent ?? '',
        discountAmount: r.discountAmount ?? '',
        totalAmount: r.totalAmount ?? '',
        groupPersonPrice: r.groupPersonPrice ?? '',
        paidAmount: r.paidAmount,
        remainingAmount: r.remainingAmount,
        notes: r.notes,
        paymentMethod: r.paymentMethod,
        lastModifiedBy: r.lastModifiedBy,
        images: imgs,
        hasBooking: Boolean(r.hasBooking),
        bookingStatus: r.bookingStatus,
        bookingFrom: r.bookingFrom,
        bookingTo: r.bookingTo,
        bookingCustomer: r.bookingCustomer,
        bookingPhone: r.bookingPhone,
        bookingPrice: r.bookingPrice,
        bookingBy: r.bookingBy,
        bookingPayment: r.bookingPayment,
        bookingDeposit: r.bookingDeposit,
      };
    })
  );

  return {
    isSetup: true,
    hotelId,
    isActivated: lic.active,
    licenseActive: priv?.licenseActive ?? lic.active,
    licenseExpiryDate: priv?.licenseExpiryDate || '',
    ...brand,
    carouselTexts: syncedPub.carouselTexts || [],
    employees: empDocs.map((e) => ({ name: e.name })),
    rooms: resolvedRooms,
    knownGuests: collectKnownGuests(roomDocs, archiveDocs),
    appWebUrl: buildHotelWebUrl(hotelId),
    ...(sess.role === 'ADMIN' ? { playConfig: priv.playConfig } : {}),
  };
}

function toPublicRoomPayload(room: RoomDoc) {
  return {
    id: room.id,
    rowIndex: room.rowIndex,
    number: room.number,
    type: room.type,
    beds: room.beds,
    status: room.status,
    isAvailable: String(room.status || '').trim() === 'متاحة',
    hasBooking: Boolean(room.hasBooking),
    images: (room.images || []).slice(0, 6),
    ownerUid: room.ownerUid,
    updatedAt: serverTimestamp(),
  };
}

function emptyCleaningRoomFields(room: RoomDoc): RoomDoc {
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

function buildWritableRoomFields(room: RoomDoc) {
  return {
    id: room.id,
    rowIndex: room.rowIndex,
    number: room.number,
    type: room.type,
    beds: room.beds,
    status: room.status,
    fromDate: room.fromDate || '',
    toDate: room.toDate || '',
    guestName: room.guestName || '',
    companyName: room.companyName || '',
    phone: room.phone || '',
    nights: room.nights || '',
    guestsCount: room.guestsCount || '',
    price: room.price || '',
    discountPercent: room.discountPercent || '',
    discountAmount: room.discountAmount || '',
    totalAmount: room.totalAmount || '',
    groupPersonPrice: room.groupPersonPrice || '',
    paidAmount: room.paidAmount || '',
    remainingAmount: room.remainingAmount || '',
    notes: room.notes || '',
    paymentMethod: room.paymentMethod || 'نقدي',
    lastModifiedBy: room.lastModifiedBy || '',
    images: (room.images || []).slice(0, 6),
    hasBooking: Boolean(room.hasBooking),
    bookingStatus: room.bookingStatus || '',
    bookingFrom: room.bookingFrom || '',
    bookingTo: room.bookingTo || '',
    bookingCustomer: room.bookingCustomer || '',
    bookingPhone: room.bookingPhone || '',
    bookingPrice: room.bookingPrice || '',
    bookingBy: room.bookingBy || '',
    bookingPayment: room.bookingPayment || 'FIB',
    bookingDeposit: room.bookingDeposit || '',
    ownerUid: room.ownerUid,
    updatedAt: serverTimestamp(),
  };
}

async function persistPlayConfigDoc(
  config: PlayStoreConfig,
  _actor: { actorName: string; actorRole: UserRole },
  hotelId: string
): Promise<PlayStoreConfig> {
  const pkg = cleanText(config.packageName, 120);
  if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(pkg)) {
    throw new Error('صيغة معرف الحزمة (Package Name) غير صالحة، مثال: com.rtm.hotel');
  }

  const rawFingerprints = Array.isArray(config.sha256Fingerprints)
    ? config.sha256Fingerprints
    : String(config.sha256Fingerprints || '')
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  for (const fp of rawFingerprints) {
    if (!/^([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/.test(fp)) {
      throw new Error(`بصمة SHA-256 غير صالحة: ${fp}`);
    }
  }

  const pub = await readHotelPublicDoc(hotelId);
  const nextPlayConfig: PlayStoreConfig = {
    packageName: pkg,
    sha256Fingerprints: rawFingerprints.slice(0, 10).map((f) => f.toUpperCase()),
    appName: cleanText(config.appName, 60) || pub?.hotelName || 'rTm لإدارة الفنادق',
    shortName: cleanText(config.shortName, 12) || 'rTm',
    versionName: cleanText(config.versionName, 20) || '1.0.0',
  };

  try {
    await updateDoc(hotelPrivateRef(hotelId), {
      playConfig: nextPlayConfig,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/config/private`);
  }

  return nextPlayConfig;
}

/* ==================== Exported API Operations ==================== */

export const firestoreApi = {
  async getPublicState(): Promise<PublicStateResponse> {
    if (!isFirebaseConfigured) {
      return {
        needsAuth: true,
        isSetup: false,
        isActivated: true,
        hotelName: '',
        hotelPhone: '',
        hotelLogo: PROGRAM_ICON_URL,
        appIcon: PROGRAM_ICON_URL,
        carouselTexts: [],
        carouselImages: [],
        employees: [],
        rooms: [],
      };
    }

    const [user, hotelId] = await Promise.all([waitForAuthReady(), resolveActiveHotelId()]);
    if (!hotelId) {
      return {
        needsAuth: !user,
        isSetup: false,
        isActivated: true,
        hotelName: '',
        hotelPhone: '',
        hotelLogo: PROGRAM_ICON_URL,
        appIcon: PROGRAM_ICON_URL,
        carouselTexts: [],
        carouselImages: [],
        employees: [],
        rooms: [],
      };
    }

    let pub = await readHotelPublicDoc(hotelId);
    if (!pub || !pub.isSetup) {
      return {
        needsAuth: !user,
        isSetup: false,
        hotelId,
        isActivated: true,
        hotelName: '',
        hotelPhone: '',
        hotelLogo: PROGRAM_ICON_URL,
        appIcon: PROGRAM_ICON_URL,
        carouselTexts: [],
        carouselImages: [],
        employees: [],
        rooms: [],
      };
    }

    let priv: HotelPrivateDoc | null = null;
    if (user && user.emailVerified) {
      try {
        const authorized = await isCurrentUserAuthorizedStaff(hotelId);
        if (authorized) {
          priv = await readHotelPrivateDoc(hotelId);
        }
      } catch {
        priv = null;
      }
    }

    const lic = checkLicenseEffective(pub, priv);
    if (priv && user && user.emailVerified) {
      pub = await syncHotelPublicLicenseIfOwner(hotelId, user.uid, pub, lic);
    }

    const brand = await buildResolvedBrand(pub, hotelId);

    if (lic.expired) {
      return {
        isSetup: true,
        needsAuth: false,
        hotelId,
        isExpired: true,
        isActivated: false,
        message: lic.message,
        ...brand,
        carouselTexts: [],
        carouselImages: [],
        employees: [],
        rooms: [],
        appWebUrl: buildHotelWebUrl(hotelId),
      };
    }

    let publicRooms: PublicRoomData[] = [];
    const roomsPath = `hotels/${hotelId}/public_rooms`;
    try {
      const q = query(
        hotelColRef(hotelId, 'public_rooms'),
        where('isAvailable', '==', true),
        limit(200)
      );
      const snap = await getDocs(q);
      const docs = snap.docs
        .map((d) => d.data() as PublicRoomData & { rowIndex?: number })
        .sort((a, b) => Number(a.rowIndex || 0) - Number(b.rowIndex || 0));

      publicRooms = await Promise.all(
        docs.map(async (r) => ({
          id: r.id,
          number: r.number,
          type: r.type,
          beds: r.beds,
          status: 'متاحة' as const,
          hasBooking: Boolean(r.hasBooking),
          images: await resolveMediaList(r.images || [], hotelId),
        }))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, roomsPath);
    }

    return {
      isSetup: true,
      needsAuth: false,
      hotelId,
      isActivated: lic.active,
      ...brand,
      carouselTexts: pub.carouselTexts || [],
      employees: (pub.employeeNames || []).map((name) => ({ name })),
      rooms: publicRooms,
      appWebUrl: buildHotelWebUrl(hotelId),
    };
  },

  async setupHotel(payload: {
    hotelName: string;
    adminPass: string;
    hotelPhone: string;
    hotelAddress?: string;
    hotelPhone1?: string;
    hotelPhone2?: string;
    hotelPhone3?: string;
    hotelEmail?: string;
    hotelMapUrl?: string;
    packageName?: string;
  }): Promise<{
    success: boolean;
    token: string;
    role: UserRole;
    name: string;
    data: AppStateResponse;
  }> {
    if (!isFirebaseConfigured) {
      throw new Error('تعذر الاتصال بخدمة البيانات السحابية حالياً.');
    }
    const hotelName = cleanText(payload.hotelName, 100);
    const adminPass = String(payload.adminPass || '').trim();
    if (!hotelName || !adminPass) {
      throw new Error('أكمل الحقول المطلوبة (اسم الفندق ورمز المدير).');
    }
    if (adminPass.length < 3) {
      throw new Error('رمز المدير يجب ألا يقل عن 3 رموز.');
    }

    const user = await ensureGoogleSignedIn();
    const hotelId = user.uid;

    const existingPub = await readHotelPublicDoc(hotelId);
    if (existingPub && existingPub.isSetup) {
      throw new Error('يوجد فندق مهيّأ مسبقاً لهذا الحساب. لا يمكن إعادة التهيئة من الواجهة.');
    }

    const [adminHash, devPasswordHash] = await Promise.all([
      hashPin(adminPass),
      hashPin(MANDATORY_DEV_PASSWORD),
    ]);
    const trialExpiryDate = getIsoDateDaysFromNow(INITIAL_TRIAL_DAYS);
    const pkgCandidate = cleanText(payload.packageName, 120) || 'com.rtm.hotel';
    const pkg = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(pkgCandidate)
      ? pkgCandidate
      : 'com.rtm.hotel';

    const publicDocPayload = {
      isSetup: true,
      isExpired: false,
      isActivated: true,
      expiryMessage: '',
      hotelName,
      hotelPhone: cleanPhone(payload.hotelPhone),
      hotelPhone1: cleanPhone(payload.hotelPhone1),
      hotelPhone2: cleanPhone(payload.hotelPhone2),
      hotelPhone3: cleanPhone(payload.hotelPhone3),
      hotelAddress: cleanText(payload.hotelAddress, 250),
      hotelEmail: cleanEmail(payload.hotelEmail),
      hotelMapUrl: normalizeMapUrl(payload.hotelMapUrl || '').slice(0, 800),
      hotelLogo: PROGRAM_ICON_URL,
      hotelBarcode: '',
      hotelLocationQr: '',
      carouselTexts: [] as string[],
      carouselImages: [] as string[],
      employeeNames: [] as string[],
      ownerUid: user.uid,
      nextRowCounter: 2,
      updatedAt: serverTimestamp(),
    };

    const privateDocPayload = {
      adminPasswordHash: adminHash,
      devPasswordHash,
      licenseActive: true,
      licenseExpiryDate: trialExpiryDate,
      playConfig: {
        ...DEFAULT_PLAY_CONFIG,
        packageName: pkg,
        appName: hotelName.slice(0, 60),
        shortName: 'rTm',
      },
      ownerUid: user.uid,
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(hotelRootRef(hotelId), {
        id: hotelId,
        ownerUid: user.uid,
        hotelName,
        isSetup: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(hotelPublicRef(hotelId), publicDocPayload);
      batch.set(hotelPrivateRef(hotelId), privateDocPayload);
      batch.update(doc(db, 'users', user.uid), {
        hotelId,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `hotels/${hotelId}`);
    }

    cachedHotelId = hotelId;
    cachedOwnerUid = user.uid;
    saveActiveHotelId(hotelId);

    const token = generateSafeId('sess');
    activeSession = {
      token,
      hotelId,
      role: 'ADMIN',
      name: 'Admin',
      expiresAt: Date.now() + SESSION_TTL_MS,
    };

    const data = await buildFullAppState(activeSession);
    return {
      success: true,
      token,
      role: 'ADMIN',
      name: 'Admin',
      data,
    };
  },

  async login(
    name: string,
    pass: string
  ): Promise<{
    success: boolean;
    expired?: boolean;
    message?: string;
    token?: string;
    role?: UserRole;
    name?: string;
  }> {
    const authReady = await waitForAuthReady();
    if (!authReady) {
      throw new Error('يرجى تسجيل الدخول بحساب Google المعتمد للمنشأة أولاً.');
    }
    const hotelId = await requireActiveHotelId();
    const authorized = await isCurrentUserAuthorizedStaff(hotelId);
    if (!authorized) {
      throw new Error('حساب Google الحالي غير مصرح له بإدارة هذا الفندق.');
    }

    const [pub, priv] = await Promise.all([
      readHotelPublicDoc(hotelId),
      readHotelPrivateDoc(hotelId),
    ]);
    if (!pub || !pub.isSetup) {
      throw new Error('النظام غير مهيّأ بعد.');
    }

    const lic = checkLicenseEffective(pub, priv);
    await syncHotelPublicLicenseIfOwner(
      hotelId,
      authReady.emailVerified ? authReady.uid : undefined,
      pub,
      lic
    );
    if (lic.expired) {
      return { success: false, expired: true, message: lic.message };
    }

    const trimmed = String(name || '').trim();
    if (trimmed === 'ADMIN' || trimmed === '__ADMIN__') {
      const ok = await verifyPin(priv.adminPasswordHash, pass);
      if (!ok) throw new Error('الحساب أو الرمز السري غير صحيح.');
      const token = generateSafeId('sess');
      activeSession = {
        token,
        hotelId,
        role: 'ADMIN',
        name: 'Admin',
        expiresAt: Date.now() + SESSION_TTL_MS,
      };
      return { success: true, token, role: 'ADMIN', name: 'Admin' };
    }

    const emps = await readEmployeesDocs(hotelId);
    const emp = emps.find((e) => e.name === trimmed);
    if (!emp) throw new Error('الحساب أو الرمز السري غير صحيح.');
    const ok = await verifyPin(emp.passwordHash, pass);
    if (!ok) throw new Error('الحساب أو الرمز السري غير صحيح.');

    const token = generateSafeId('sess');
    activeSession = {
      token,
      hotelId,
      role: 'EMP',
      name: emp.name,
      expiresAt: Date.now() + SESSION_TTL_MS,
    };
    return { success: true, token, role: 'EMP', name: emp.name };
  },

  async logout(): Promise<{ success: boolean }> {
    activeSession = null;
    actorTickets.clear();
    return { success: true };
  },

  async signOutGoogleAccount(): Promise<void> {
    clearActiveSessionToken();
    clearSavedHotelId();
    await signOutGoogle();
  },

  async verifyActor(
    name: string,
    pass: string
  ): Promise<{ success: boolean; actorName: string; ticket: string }> {
    const sess = requireHotelSession();
    const trimmed = String(name || '').trim();
    if (trimmed === 'ADMIN' || trimmed === '__ADMIN__') {
      const priv = await readHotelPrivateDoc(sess.hotelId);
      const ok = await verifyPin(priv.adminPasswordHash, pass);
      if (!ok) throw new Error('تحقق من الحساب والرمز السري.');
      return { success: true, actorName: 'Admin', ticket: createActorTicket('Admin') };
    }

    const emps = await readEmployeesDocs(sess.hotelId);
    const emp = emps.find((e) => e.name === trimmed);
    if (!emp) throw new Error('تحقق من الحساب والرمز السري.');
    const ok = await verifyPin(emp.passwordHash, pass);
    if (!ok) throw new Error('تحقق من الحساب والرمز السري.');
    return { success: true, actorName: emp.name, ticket: createActorTicket(emp.name) };
  },

  async getState(): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    return buildFullAppState(sess);
  },

  async updateAdminCredentials(
    currentPass: string,
    newPass: string
  ): Promise<{ success: boolean; token?: string; message?: string }> {
    const sess = requireAdminSession();
    const trimmedNew = String(newPass || '').trim();
    if (!trimmedNew || trimmedNew.length < 3) {
      throw new Error('يرجى إدخال رقم سري جديد لا يقل عن 3 رموز.');
    }

    const priv = await readHotelPrivateDoc(sess.hotelId);
    const ok = await verifyPin(priv.adminPasswordHash, currentPass);
    if (!ok) {
      throw new Error('الرقم السري الحالي للأدمن غير صحيح.');
    }

    const newHash = await hashPin(trimmedNew);
    try {
      await updateDoc(hotelPrivateRef(sess.hotelId), {
        adminPasswordHash: newHash,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${sess.hotelId}/config/private`);
    }

    const token = generateSafeId('sess');
    activeSession = {
      token,
      hotelId: sess.hotelId,
      role: 'ADMIN',
      name: 'Admin',
      expiresAt: Date.now() + SESSION_TTL_MS,
    };

    return {
      success: true,
      token,
      message: 'تم تحديث الرقم السري للأدمن بنجاح.',
    };
  },

  async updateHotelSettings(payload: {
    hotelName?: string;
    hotelPhone?: string;
    hotelPhone1?: string;
    hotelPhone2?: string;
    hotelPhone3?: string;
    hotelAddress?: string;
    hotelEmail?: string;
    hotelMapUrl?: string;
    clearLocation?: boolean;
    hotelLogo?: string;
    removeLogo?: boolean;
    hotelBarcode?: string;
    removeBarcode?: boolean;
    hotelLocationQr?: string;
    carouselTexts?: string[];
    carouselImages?: string[];
  }): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    if ('hotelEmail' in payload && String(payload.hotelEmail || '').trim() && !cleanEmail(payload.hotelEmail)) {
      throw new Error('صيغة البريد الإلكتروني غير صالحة.');
    }
    if ('hotelMapUrl' in payload && String(payload.hotelMapUrl || '').trim() && !normalizeMapUrl(payload.hotelMapUrl || '')) {
      throw new Error('أدخل رابط خرائط جوجل (http/https) أو إحداثيات صحيحة.');
    }

    const pub = await readHotelPublicDoc(hotelId);
    if (!pub) throw new Error('إعدادات الفندق غير موجودة.');

    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };

    const hotelName = cleanText(payload.hotelName, 100);
    if (hotelName) updates.hotelName = hotelName;
    if ('hotelPhone' in payload) updates.hotelPhone = cleanPhone(payload.hotelPhone);
    if ('hotelAddress' in payload) updates.hotelAddress = cleanText(payload.hotelAddress, 250);
    if ('hotelPhone1' in payload) updates.hotelPhone1 = cleanPhone(payload.hotelPhone1);
    if ('hotelPhone2' in payload) updates.hotelPhone2 = cleanPhone(payload.hotelPhone2);
    if ('hotelPhone3' in payload) updates.hotelPhone3 = cleanPhone(payload.hotelPhone3);
    if ('hotelEmail' in payload) updates.hotelEmail = cleanEmail(payload.hotelEmail);

    if (payload.clearLocation === true) {
      updates.hotelMapUrl = '';
      updates.hotelLocationQr = '';
    } else {
      if ('hotelMapUrl' in payload) {
        updates.hotelMapUrl = normalizeMapUrl(payload.hotelMapUrl || '').slice(0, 800);
      }
      if ('hotelLocationQr' in payload) {
        const qr = String(payload.hotelLocationQr || '').trim();
        updates.hotelLocationQr = qr.length <= 30000 ? qr : '';
      }
    }

    if (payload.removeLogo === true) {
      updates.hotelLogo = PROGRAM_ICON_URL;
    } else if ('hotelLogo' in payload && payload.hotelLogo !== undefined) {
      const logoVal = String(payload.hotelLogo || '').trim();
      if (logoVal.startsWith('data:image/')) {
        updates.hotelLogo = await persistMediaIfDataUrl(logoVal, 'public', hotelId, pub.ownerUid);
      } else {
        const cleanLogo = cleanExternalOrRefUrl(logoVal);
        if (cleanLogo) updates.hotelLogo = cleanLogo;
      }
    }

    if (payload.removeBarcode === true) {
      updates.hotelBarcode = '';
    } else if ('hotelBarcode' in payload && payload.hotelBarcode !== undefined) {
      const bcVal = String(payload.hotelBarcode || '').trim();
      if (!bcVal) {
        updates.hotelBarcode = '';
      } else if (bcVal.startsWith('data:image/')) {
        updates.hotelBarcode = await persistMediaIfDataUrl(bcVal, 'public', hotelId, pub.ownerUid);
      } else {
        updates.hotelBarcode = cleanExternalOrRefUrl(bcVal);
      }
    }

    if (Array.isArray(payload.carouselTexts)) {
      updates.carouselTexts = payload.carouselTexts
        .map((t) => cleanText(t, 200))
        .filter(Boolean)
        .slice(0, 10);
    }

    if (Array.isArray(payload.carouselImages)) {
      const nextImages: string[] = [];
      const cachePrefix = `${hotelId}::`;
      for (const item of payload.carouselImages.slice(0, 10)) {
        const val = String(item || '').trim();
        if (!val) continue;
        if (val.startsWith('data:image/')) {
          let matchedMediaId = '';
          for (const [mKey, mData] of mediaCache.entries()) {
            if (mKey.startsWith(cachePrefix) && mData === val) {
              matchedMediaId = mKey.slice(cachePrefix.length);
              break;
            }
          }
          if (matchedMediaId) {
            nextImages.push(`media:${matchedMediaId}`);
          } else {
            nextImages.push(await persistMediaIfDataUrl(val, 'public', hotelId, pub.ownerUid));
          }
        } else {
          const clean = cleanExternalOrRefUrl(val);
          if (clean) nextImages.push(clean);
        }
      }
      updates.carouselImages = nextImages.slice(0, 10);
    }

    try {
      const batch = writeBatch(db);
      batch.update(hotelPublicRef(hotelId), updates);
      if (hotelName) {
        batch.update(hotelRootRef(hotelId), {
          hotelName,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/config/public`);
    }

    return buildFullAppState(sess);
  },

  async addEmployee(nameRaw: string, passRaw: string): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const name = cleanText(nameRaw, 60);
    const pass = String(passRaw || '').trim();
    if (!name) throw new Error('يرجى إدخال اسم الموظف.');
    if (name.toLowerCase() === 'admin' || name === 'مدير') {
      throw new Error('هذا الاسم محجوز للنظام.');
    }
    if (!pass || pass.length < 3) {
      throw new Error('الرمز السري يجب ألا يقل عن 3 رموز.');
    }

    const [pub, emps] = await Promise.all([readHotelPublicDoc(hotelId), readEmployeesDocs(hotelId)]);
    if (!pub) throw new Error('إعدادات الفندق غير موجودة.');
    if (emps.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('اسم الموظف مسجل مسبقاً.');
    }

    const empId = generateSafeId('emp');
    const passwordHash = await hashPin(pass);
    const nextNames = [...emps.map((e) => e.name), name].slice(0, 50);

    try {
      const batch = writeBatch(db);
      batch.set(hotelSubDocRef(hotelId, 'employees', empId), {
        id: empId,
        name,
        passwordHash,
        ownerUid: pub.ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(hotelPublicRef(hotelId), {
        employeeNames: nextNames,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `hotels/${hotelId}/employees/${empId}`);
    }

    return buildFullAppState(sess);
  },

  async updateEmployee(
    idx: number,
    originalName: string,
    newNameRaw: string,
    newPassRaw: string
  ): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const newName = cleanText(newNameRaw, 60);
    const newPass = String(newPassRaw || '').trim();
    if (!newName) throw new Error('يرجى إدخال اسم الموظف.');
    if (newName.toLowerCase() === 'admin' || newName === 'مدير') {
      throw new Error('هذا الاسم محجوز للنظام.');
    }
    if (newPass && newPass.length < 3) {
      throw new Error('الرمز السري يجب ألا يقل عن 3 رموز.');
    }

    const emps = await readEmployeesDocs(hotelId);
    let targetIdx = emps.findIndex((e) => e.name === originalName);
    if (targetIdx === -1 && Number.isInteger(idx) && idx >= 0 && idx < emps.length) {
      targetIdx = idx;
    }
    if (targetIdx === -1) throw new Error('تعذر العثور على سجل الموظف المطلوب تعديله.');
    if (emps.some((e, i) => i !== targetIdx && e.name.toLowerCase() === newName.toLowerCase())) {
      throw new Error('اسم الموظف مسجل مسبقاً.');
    }

    const target = emps[targetIdx];
    const nextHash = newPass ? await hashPin(newPass) : target.passwordHash;
    const nextNames = emps.map((e, i) => (i === targetIdx ? newName : e.name)).slice(0, 50);

    try {
      const batch = writeBatch(db);
      batch.update(hotelSubDocRef(hotelId, 'employees', target.id), {
        name: newName,
        passwordHash: nextHash,
        updatedAt: serverTimestamp(),
      });
      batch.update(hotelPublicRef(hotelId), {
        employeeNames: nextNames,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/employees/${target.id}`);
    }

    return buildFullAppState(sess);
  },

  async deleteEmployee(idx: number, name: string): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const emps = await readEmployeesDocs(hotelId);
    let targetIdx = emps.findIndex((e) => e.name === name);
    if (targetIdx === -1 && Number.isInteger(idx) && idx >= 0 && idx < emps.length) {
      targetIdx = idx;
    }
    if (targetIdx === -1) throw new Error('تعذر العثور على سجل الموظف المطلوب حذفه.');

    const target = emps[targetIdx];
    const nextNames = emps.filter((_, i) => i !== targetIdx).map((e) => e.name).slice(0, 50);

    try {
      const batch = writeBatch(db);
      batch.delete(hotelSubDocRef(hotelId, 'employees', target.id));
      batch.update(hotelPublicRef(hotelId), {
        employeeNames: nextNames,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `hotels/${hotelId}/employees/${target.id}`);
    }

    return buildFullAppState(sess);
  },

  async addRoom(
    numberRaw: string,
    typeRaw: string,
    bedsRaw: string,
    imagesRaw: string[] = []
  ): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const number = cleanText(numberRaw, 30);
    const type = String(typeRaw || '').trim() as RoomType;
    const beds = normalizeBedsFormula(bedsRaw, '1').slice(0, 20);
    if (!number) throw new Error('أدخل رقم الغرفة.');
    if (!ROOM_TYPES.includes(type)) throw new Error('نوع الغرفة غير صالح.');

    const [pub, rooms] = await Promise.all([readHotelPublicDoc(hotelId), readRoomsDocs(hotelId)]);
    if (!pub) throw new Error('إعدادات الفندق غير موجودة.');
    if (rooms.some((r) => r.number.toLowerCase() === number.toLowerCase())) {
      throw new Error(`رقم الغرفة (${number}) موجود مسبقاً!`);
    }

    const rowIndex = Math.max(2, Number(pub.nextRowCounter || 2));
    const roomId = `room_${rowIndex}`;

    const imageRefs: string[] = [];
    for (const img of imagesRaw.slice(0, 6)) {
      const val = String(img || '').trim();
      if (!val) continue;
      if (val.startsWith('data:image/')) {
        imageRefs.push(await persistMediaIfDataUrl(val, 'public', hotelId, pub.ownerUid));
      } else {
        const clean = cleanExternalOrRefUrl(val);
        if (clean) imageRefs.push(clean);
      }
    }

    const newRoom: RoomDoc = {
      id: roomId,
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
      images: imageRefs,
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
      ownerUid: pub.ownerUid,
    };

    try {
      const batch = writeBatch(db);
      batch.set(hotelSubDocRef(hotelId, 'rooms', roomId), buildWritableRoomFields(newRoom));
      batch.set(hotelSubDocRef(hotelId, 'public_rooms', roomId), toPublicRoomPayload(newRoom));
      batch.update(hotelPublicRef(hotelId), {
        nextRowCounter: rowIndex + 1,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `hotels/${hotelId}/rooms/${roomId}`);
    }

    return buildFullAppState(sess);
  },

  async updateRoom(
    rowIndex: number,
    numberRaw: string,
    typeRaw: string,
    bedsRaw: string,
    imagesRaw?: string[],
    isMaintenance?: boolean
  ): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const number = cleanText(numberRaw, 30);
    const type = String(typeRaw || '').trim() as RoomType;
    const beds = normalizeBedsFormula(bedsRaw, '1').slice(0, 20);
    if (!number) throw new Error('أدخل رقم الغرفة.');
    if (!ROOM_TYPES.includes(type)) throw new Error('نوع الغرفة غير صالح.');

    const rooms = await readRoomsDocs(hotelId);
    const target = rooms.find((r) => r.rowIndex === rowIndex);
    if (!target) throw new Error('تعذر العثور على الغرفة.');
    if (rooms.some((r) => r.rowIndex !== rowIndex && r.number.toLowerCase() === number.toLowerCase())) {
      throw new Error(`رقم الغرفة (${number}) مستخدم لغرفة أخرى!`);
    }

    const updated: RoomDoc = { ...target };
    if (typeof isMaintenance === 'boolean') {
      if (target.status === 'مشغولة' && isMaintenance) {
        throw new Error('لا يمكن وضع غرفة مشغولة تحت الصيانة.');
      }
      if (target.status !== 'مشغولة') {
        updated.status = isMaintenance
          ? 'تحت الصيانة'
          : target.status === 'تحت الصيانة'
            ? 'متاحة'
            : target.status;
      }
    }

    updated.number = number;
    updated.type = type;
    updated.beds = beds;

    if (Array.isArray(imagesRaw)) {
      const nextImgs: string[] = [];
      const cachePrefix = `${hotelId}::`;
      for (const item of imagesRaw.slice(0, 6)) {
        const val = String(item || '').trim();
        if (!val) continue;
        if (val.startsWith('data:image/')) {
          let matchedId = '';
          for (const [mKey, mData] of mediaCache.entries()) {
            if (mKey.startsWith(cachePrefix) && mData === val) {
              matchedId = mKey.slice(cachePrefix.length);
              break;
            }
          }
          nextImgs.push(
            matchedId
              ? `media:${matchedId}`
              : await persistMediaIfDataUrl(val, 'public', hotelId, target.ownerUid)
          );
        } else {
          const clean = cleanExternalOrRefUrl(val);
          if (clean) nextImgs.push(clean);
        }
      }
      updated.images = nextImgs;
    }

    try {
      const batch = writeBatch(db);
      batch.set(hotelSubDocRef(hotelId, 'rooms', updated.id), buildWritableRoomFields(updated));
      batch.set(hotelSubDocRef(hotelId, 'public_rooms', updated.id), toPublicRoomPayload(updated));
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms/${updated.id}`);
    }

    return buildFullAppState(sess);
  },

  async setRoomMaintenance(rowIndex: number, underMaintenance: boolean): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const rooms = await readRoomsDocs(hotelId);
    const target = rooms.find((r) => r.rowIndex === rowIndex);
    if (!target) throw new Error('تعذر العثور على الغرفة.');
    if (target.status === 'مشغولة' && underMaintenance) {
      throw new Error('لا يمكن وضع غرفة مشغولة تحت الصيانة.');
    }

    const nextStatus: RoomStatus = underMaintenance ? 'تحت الصيانة' : 'متاحة';
    const updated: RoomDoc = { ...target, status: nextStatus };

    try {
      const batch = writeBatch(db);
      batch.update(hotelSubDocRef(hotelId, 'rooms', updated.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      batch.update(hotelSubDocRef(hotelId, 'public_rooms', updated.id), {
        status: nextStatus,
        isAvailable: nextStatus === 'متاحة',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms/${updated.id}`);
    }

    return buildFullAppState(sess);
  },

  async deleteRoom(rowIndex: number): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const rooms = await readRoomsDocs(hotelId);
    const target = rooms.find((r) => r.rowIndex === rowIndex);
    if (!target) throw new Error('تعذر العثور على الغرفة.');

    try {
      const batch = writeBatch(db);
      batch.delete(hotelSubDocRef(hotelId, 'rooms', target.id));
      batch.delete(hotelSubDocRef(hotelId, 'public_rooms', target.id));
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `hotels/${hotelId}/rooms/${target.id}`);
    }

    return buildFullAppState(sess);
  },

  async setRoomCleaningDone(rowIndex: number): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    const rooms = await readRoomsDocs(hotelId);
    const room = rooms.find((r) => r.rowIndex === rowIndex);
    if (!room) throw new Error('تعذر العثور على الغرفة.');
    const cur = String(room.status || 'متاحة').trim();
    if (cur === 'مشغولة') throw new Error('الغرفة مشغولة حالياً ولا يمكن تحويلها.');
    if (cur === 'تحت الصيانة') throw new Error('الغرفة محددة تحت الصيانة من قبل الإدارة.');

    try {
      const batch = writeBatch(db);
      batch.update(hotelSubDocRef(hotelId, 'rooms', room.id), {
        status: 'متاحة',
        updatedAt: serverTimestamp(),
      });
      batch.update(hotelSubDocRef(hotelId, 'public_rooms', room.id), {
        status: 'متاحة',
        isAvailable: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms/${room.id}`);
    }

    return buildFullAppState(sess);
  },

  async saveRoomBooking(data: Record<string, unknown>): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    const rowIndex = Number(data.rowIndex);
    const rooms = await readRoomsDocs(hotelId);
    const room = rooms.find((r) => r.rowIndex === rowIndex);
    if (!room) throw new Error('تعذر العثور على الغرفة.');

    const curStatus = String(room.status || 'متاحة').trim();
    if (curStatus === 'تحت الصيانة') {
      throw new Error('الغرفة محددة تحت الصيانة من قبل الإدارة ولا يمكن تسكينها.');
    }
    if (curStatus === 'تحت التنظيف') {
      throw new Error('الغرفة تحت التنظيف. يرجى تأكيد إتمام التنظيف وإتاحتها أولاً.');
    }

    const actor = consumeActorTicket(sess, data.actorTicket as string | undefined);
    const timestamp = formatTimestamp();
    const actionLabel = data.isEdit ? 'تمديد' : 'تسجيل سكن';
    const modifierInfo = `${actor} (${actionLabel} في ${timestamp})`;
    const combinedModifier = (
      room.lastModifiedBy ? `${room.lastModifiedBy} ➔ ${modifierInfo}` : modifierInfo
    ).slice(-500);

    const fromDate = cleanDate(data.fromDate);
    const toDate = cleanDate(data.toDate);
    const company = cleanText(data.companyName, 120);
    const calculated = calcNightsBetweenDates(fromDate, toDate);
    const nights = calculated > 0 ? calculated : Math.max(0, Math.round(cleanNum(data.nights)));
    const guestsCount = Math.max(1, Math.round(cleanNum(data.guestsCount) || 1));

    const pricing = computeStayPricing({
      companyName: company,
      nights,
      guestsCount,
      personPrice: cleanNum(data.groupPersonPrice),
      baseNightlyPrice: cleanNum(data.price),
      discountType: data.discountType === 'percent' ? 'percent' : 'amount',
      discountInput:
        data.discountType === 'percent'
          ? cleanNum(data.discountPercent)
          : cleanNum(data.discountAmount),
      paidInput: cleanNum(data.paidAmount),
    });

    const nextRoom: RoomDoc = {
      ...room,
      status: 'مشغولة',
      fromDate,
      toDate,
      guestName: cleanText(data.guestName, 120),
      companyName: company,
      phone: cleanPhone(data.phone),
      nights: String(pricing.nights),
      guestsCount: String(pricing.guestsCount),
      groupPersonPrice:
        pricing.isGroup && pricing.personPrice > 0 ? String(pricing.personPrice) : '',
      price: pricing.nightlyRate > 0 ? String(pricing.nightlyRate) : '',
      discountPercent: '',
      discountAmount:
        !pricing.isGroup && pricing.discountAmount > 0 ? String(pricing.discountAmount) : '',
      totalAmount: pricing.finalTotal > 0 ? String(pricing.finalTotal) : '',
      paidAmount: pricing.isGroup ? '' : String(pricing.paidAmount),
      remainingAmount: pricing.isGroup ? '' : String(pricing.remainingAmount),
      notes: cleanText(data.notes, 600),
      paymentMethod: cleanPayMethod(data.paymentMethod, 'نقدي'),
      lastModifiedBy: combinedModifier,
    };

    if (data.clearReservation === true) {
      nextRoom.hasBooking = false;
      nextRoom.bookingStatus = '';
      nextRoom.bookingFrom = '';
      nextRoom.bookingTo = '';
      nextRoom.bookingCustomer = '';
      nextRoom.bookingPhone = '';
      nextRoom.bookingPrice = '';
      nextRoom.bookingBy = '';
      nextRoom.bookingPayment = 'FIB';
      nextRoom.bookingDeposit = '';
    }

    try {
      const batch = writeBatch(db);
      const { id: _id, rowIndex: _ri, number: _num, type: _tp, beds: _bd, images: _im, ownerUid: _ow, ...staffFields } =
        buildWritableRoomFields(nextRoom);
      batch.update(hotelSubDocRef(hotelId, 'rooms', room.id), staffFields);
      batch.update(hotelSubDocRef(hotelId, 'public_rooms', room.id), {
        status: 'مشغولة',
        isAvailable: false,
        hasBooking: nextRoom.hasBooking,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms/${room.id}`);
    }

    await recordAuditLog({
      action: data.isEdit ? 'تمديد سكن' : 'تسجيل سكن',
      category: data.isEdit ? 'extend' : 'checkin',
      actorName: actor,
      actorRole: sess.role,
      target: `غرفة ${room.number}`,
      details: `النزيل: ${nextRoom.guestName || '-'}${nextRoom.companyName ? ` (${nextRoom.companyName})` : ''} | ${fromDate || '-'} ← ${toDate || '-'} | الإجمالي: ${nextRoom.totalAmount || '0'}`,
      hotelId,
      ownerUid: room.ownerUid,
    });

    return buildFullAppState(sess);
  },

  async saveAdvanceReservation(data: Record<string, unknown>): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    const rowIndex = Number(data.rowIndex);
    const rooms = await readRoomsDocs(hotelId);
    const room = rooms.find((r) => r.rowIndex === rowIndex);
    if (!room) throw new Error('تعذر العثور على الغرفة.');

    const actor = consumeActorTicket(sess, data.actorTicket as string | undefined);
    const resFields = {
      hasBooking: true,
      bookingStatus: 'محجوزة',
      bookingFrom: cleanDate(data.fromDate),
      bookingTo: cleanDate(data.toDate),
      bookingCustomer: cleanText(data.customerName, 120),
      bookingPhone: cleanPhone(data.phone),
      bookingPrice: String(cleanNum(data.pricePerNight)),
      bookingBy: cleanText(`${actor} (${formatTimestamp()})`, 200),
      bookingPayment: cleanPayMethod(data.paymentMethod, 'FIB'),
      bookingDeposit: String(cleanNum(data.depositAmount)),
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.update(hotelSubDocRef(hotelId, 'rooms', room.id), resFields);
      batch.update(hotelSubDocRef(hotelId, 'public_rooms', room.id), {
        hasBooking: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms/${room.id}`);
    }

    await recordAuditLog({
      action: 'حجز مسبق',
      category: 'booking',
      actorName: actor,
      actorRole: sess.role,
      target: `غرفة ${room.number}`,
      details: `العميل: ${resFields.bookingCustomer || '-'} | ${resFields.bookingFrom || '-'} ← ${resFields.bookingTo || '-'} | عربون: ${resFields.bookingDeposit || '0'}`,
      hotelId,
      ownerUid: room.ownerUid,
    });

    return buildFullAppState(sess);
  },

  async cancelAdvanceReservation(rowIndex: number): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    const rooms = await readRoomsDocs(hotelId);
    const room = rooms.find((r) => r.rowIndex === rowIndex);
    if (!room) throw new Error('تعذر العثور على الغرفة.');

    try {
      const batch = writeBatch(db);
      batch.update(hotelSubDocRef(hotelId, 'rooms', room.id), {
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
        updatedAt: serverTimestamp(),
      });
      batch.update(hotelSubDocRef(hotelId, 'public_rooms', room.id), {
        hasBooking: false,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms/${room.id}`);
    }

    await recordAuditLog({
      action: 'إلغاء حجز مسبق',
      category: 'booking',
      actorName: sess.name,
      actorRole: sess.role,
      target: `غرفة ${room.number}`,
      details: `إلغاء الحجز للعميل: ${room.bookingCustomer || '-'}`,
      hotelId,
      ownerUid: room.ownerUid,
    });

    return buildFullAppState(sess);
  },

  async transferRoomReservation(fromRowIndex: number, toRowIndex: number): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    if (fromRowIndex === toRowIndex) {
      throw new Error('يرجى اختيار غرفة مصدر وغرفة وجهة مختلفتين.');
    }

    const rooms = await readRoomsDocs(hotelId);
    const src = rooms.find((r) => r.rowIndex === fromRowIndex);
    const dst = rooms.find((r) => r.rowIndex === toRowIndex);
    if (!src || !dst) throw new Error('تعذر العثور على الغرف المختارة.');
    if (!src.hasBooking) throw new Error('لا يوجد حجز مثبت في الغرفة المصدر.');
    if (dst.hasBooking) throw new Error('الغرفة الوجهة تحتوي على حجز مسبق.');
    if (dst.status === 'تحت الصيانة') {
      throw new Error(`الغرفة الوجهة (${dst.number}) تحت الصيانة حالياً.`);
    }

    try {
      const batch = writeBatch(db);
      batch.update(hotelSubDocRef(hotelId, 'rooms', dst.id), {
        hasBooking: true,
        bookingStatus: 'محجوزة',
        bookingFrom: src.bookingFrom,
        bookingTo: src.bookingTo,
        bookingCustomer: src.bookingCustomer,
        bookingPhone: src.bookingPhone,
        bookingPrice: src.bookingPrice,
        bookingDeposit: src.bookingDeposit,
        bookingPayment: src.bookingPayment,
        bookingBy: cleanText(
          `${sess.name} (نقل حجز من ${src.number} إلى ${dst.number} - ${formatTimestamp()})`,
          200
        ),
        updatedAt: serverTimestamp(),
      });
      batch.update(hotelSubDocRef(hotelId, 'public_rooms', dst.id), {
        hasBooking: true,
        updatedAt: serverTimestamp(),
      });
      batch.update(hotelSubDocRef(hotelId, 'rooms', src.id), {
        hasBooking: false,
        bookingStatus: '',
        bookingFrom: '',
        bookingTo: '',
        bookingCustomer: '',
        bookingPhone: '',
        bookingPrice: '',
        bookingDeposit: '',
        bookingBy: '',
        updatedAt: serverTimestamp(),
      });
      batch.update(hotelSubDocRef(hotelId, 'public_rooms', src.id), {
        hasBooking: false,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms`);
    }

    await recordAuditLog({
      action: 'نقل حجز',
      category: 'booking',
      actorName: sess.name,
      actorRole: sess.role,
      target: `غرفة ${src.number} ➔ ${dst.number}`,
      details: `نقل حجز العميل (${src.bookingCustomer || '-'}) من غرفة ${src.number} إلى ${dst.number}`,
      hotelId,
      ownerUid: src.ownerUid,
    });

    return buildFullAppState(sess);
  },

  async settleAndCheckoutRoom(payload: {
    rowIndex: number;
    totalAmount: number;
    paymentMethod: string;
    actorTicket?: string;
  }): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    const rooms = await readRoomsDocs(hotelId);
    const room = rooms.find((r) => r.rowIndex === payload.rowIndex);
    if (!room) throw new Error('تعذر العثور على الغرفة.');

    const actor = consumeActorTicket(sess, payload.actorTicket);
    const company = String(room.companyName || '').trim();
    const calcNights = calcNightsBetweenDates(room.fromDate, room.toDate);
    const nightsNum = calcNights > 0 ? calcNights : Math.max(0, Math.round(Number(room.nights) || 0));
    const guestsNum = Math.max(1, Math.round(Number(room.guestsCount) || 1));

    const pricing = computeStayPricing({
      companyName: company,
      nights: nightsNum,
      guestsCount: guestsNum,
      personPrice: cleanNum(room.groupPersonPrice),
      baseNightlyPrice: cleanNum(room.price),
      discountType: cleanNum(room.discountAmount) > 0 ? 'amount' : 'percent',
      discountInput:
        cleanNum(room.discountAmount) > 0
          ? cleanNum(room.discountAmount)
          : cleanNum(room.discountPercent),
      paidInput: cleanNum(room.paidAmount),
    });

    const storedTotal = cleanNum(room.totalAmount);
    const computedTotal = company
      ? pricing.finalTotal > 0
        ? pricing.finalTotal
        : storedTotal
      : payload.totalAmount > 0
        ? Math.round(payload.totalAmount)
        : pricing.finalTotal > 0
          ? pricing.finalTotal
          : storedTotal;

    const payMethod = cleanPayMethod(payload.paymentMethod, 'نقدي');
    const discNote =
      !company && pricing.discountAmount > 0
        ? ` (بعد خصم ${pricing.discountAmount.toLocaleString()} دينار)`
        : '';

    const checkedOutBy = cleanText(`${actor} (${formatTimestamp()})`, 200);
    const archiveId = generateSafeId('arc');
    const archiveDocPayload = {
      id: archiveId,
      roomNumber: cleanText(room.number, 30),
      roomType: cleanText(room.type, 40),
      beds: cleanText(room.beds, 20),
      fromDate: cleanDate(room.fromDate),
      toDate: cleanDate(room.toDate),
      guestName: cleanText(room.guestName, 120),
      companyName: cleanText(company, 120),
      phone: cleanPhone(room.phone),
      nights: Math.max(0, Math.round(nightsNum)),
      guestsCount: Math.max(1, Math.round(guestsNum)),
      groupPersonPrice: company && pricing.personPrice > 0 ? pricing.personPrice : 0,
      price: pricing.nightlyRate > 0 ? pricing.nightlyRate : 0,
      discountPercent: 0,
      discountAmount: !company && pricing.discountAmount > 0 ? pricing.discountAmount : 0,
      totalAmount: computedTotal,
      paidAmount: computedTotal,
      remainingAmount: 0,
      paymentMethod: company ? 'كروب / شركة' : payMethod,
      notes: cleanText(
        `${room.notes} ${
          company
            ? `[إخلاء نزيل كروب/شركة: ${company}]`
            : `[تمت تصفية الحساب والإخلاء - الدفع: ${payMethod}${discNote}]`
        }`,
        700
      ),
      lastModifiedBy: cleanText(room.lastModifiedBy, 500),
      checkedOutBy,
      totalDisplay: company && computedTotal <= 0 ? 'حساب شركة' : String(computedTotal),
      checkoutDay: extractCheckoutDay(checkedOutBy, room.toDate),
      ownerUid: room.ownerUid,
      createdAt: serverTimestamp(),
    };

    const cleanedRoom = emptyCleaningRoomFields(room);
    const {
      id: _id,
      rowIndex: _ri,
      number: _num,
      type: _tp,
      beds: _bd,
      images: _im,
      ownerUid: _ow,
      ...staffResetFields
    } = buildWritableRoomFields(cleanedRoom);

    try {
      const batch = writeBatch(db);
      batch.set(hotelSubDocRef(hotelId, 'archive', archiveId), archiveDocPayload);
      batch.update(hotelSubDocRef(hotelId, 'rooms', room.id), staffResetFields);
      batch.update(hotelSubDocRef(hotelId, 'public_rooms', room.id), {
        status: 'تحت التنظيف',
        isAvailable: false,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      invalidateArchiveCache();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `hotels/${hotelId}/archive/${archiveId}`);
    }

    await recordAuditLog({
      action: 'إخلاء وتصفية حساب',
      category: 'checkout',
      actorName: actor,
      actorRole: sess.role,
      target: `غرفة ${room.number}`,
      details: `النزيل: ${room.guestName || '-'}${company ? ` (${company})` : ''} | المبلغ: ${computedTotal.toLocaleString()} | ${company ? 'كروب / شركة' : payMethod}`,
      hotelId,
      ownerUid: room.ownerUid,
    });

    return buildFullAppState(sess);
  },

  async transferOccupiedGuest(fromRowIndex: number, toRowIndex: number): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    if (fromRowIndex === toRowIndex) {
      throw new Error('يرجى اختيار غرفة مصدر وغرفة وجهة مختلفتين.');
    }

    const rooms = await readRoomsDocs(hotelId);
    const src = rooms.find((r) => r.rowIndex === fromRowIndex);
    const dst = rooms.find((r) => r.rowIndex === toRowIndex);
    if (!src || !dst) throw new Error('تعذر العثور على الغرف المختارة.');
    if (src.status !== 'مشغولة') throw new Error(`الغرفة المصدر (${src.number}) ليست مشغولة حالياً.`);
    if (dst.status !== 'متاحة') {
      throw new Error(`الغرفة الوجهة (${dst.number}) ليست متاحة حالياً (${dst.status}).`);
    }

    const log = `${sess.name} (نقل نزيل من غرفة ${src.number} إلى غرفة ${dst.number} في ${formatTimestamp()})`;
    const prevHist = (src.lastModifiedBy ? `${src.lastModifiedBy} ➔ ${log}` : log).slice(-500);

    const dstUpdated: RoomDoc = {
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

    const srcCleared = emptyCleaningRoomFields(src);
    const {
      id: _id1,
      rowIndex: _ri1,
      number: _n1,
      type: _t1,
      beds: _b1,
      images: _i1,
      ownerUid: _o1,
      ...dstStaff
    } = buildWritableRoomFields(dstUpdated);
    const {
      id: _id2,
      rowIndex: _ri2,
      number: _n2,
      type: _t2,
      beds: _b2,
      images: _i2,
      ownerUid: _o2,
      ...srcStaff
    } = buildWritableRoomFields(srcCleared);

    try {
      const batch = writeBatch(db);
      batch.update(hotelSubDocRef(hotelId, 'rooms', dst.id), dstStaff);
      batch.update(hotelSubDocRef(hotelId, 'public_rooms', dst.id), {
        status: 'مشغولة',
        isAvailable: false,
        updatedAt: serverTimestamp(),
      });
      batch.update(hotelSubDocRef(hotelId, 'rooms', src.id), srcStaff);
      batch.update(hotelSubDocRef(hotelId, 'public_rooms', src.id), {
        status: 'تحت التنظيف',
        isAvailable: false,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms`);
    }

    return buildFullAppState(sess);
  },

  async checkoutCompanyGroupRooms(
    companyName: string,
    checkoutStamp?: string
  ): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    const target = cleanText(companyName, 120);
    if (!target) throw new Error('يرجى اختيار اسم الشركة أو الكروب.');

    const rooms = await readRoomsDocs(hotelId);
    const matched = rooms.filter(
      (r) => r.status === 'مشغولة' && String(r.companyName || '').trim() === target
    );
    if (matched.length === 0) {
      throw new Error(`لا توجد غرف مشغولة حالياً تابعة للكروب (${target}).`);
    }

    const stamp = cleanText(
      checkoutStamp || `${sess.name} (إخلاء كروب ${target} في ${formatTimestamp()})`,
      200
    );

    try {
      const batch = writeBatch(db);
      for (const r of matched) {
        const calcNights = calcNightsBetweenDates(r.fromDate, r.toDate);
        const nightsNum = calcNights > 0 ? calcNights : Math.max(0, Math.round(Number(r.nights) || 0));
        const guestsNum = Math.max(1, Math.round(Number(r.guestsCount) || 1));
        const pricing = computeStayPricing({
          companyName: target,
          nights: nightsNum,
          guestsCount: guestsNum,
          personPrice: cleanNum(r.groupPersonPrice),
          baseNightlyPrice: cleanNum(r.price),
        });
        const storedTotal = cleanNum(r.totalAmount);
        const finalGroupTotal = pricing.finalTotal > 0 ? pricing.finalTotal : storedTotal;
        const archiveId = generateSafeId('arc');

        batch.set(hotelSubDocRef(hotelId, 'archive', archiveId), {
          id: archiveId,
          roomNumber: cleanText(r.number, 30),
          roomType: cleanText(r.type, 40),
          beds: cleanText(r.beds, 20),
          fromDate: cleanDate(r.fromDate),
          toDate: cleanDate(r.toDate),
          guestName: cleanText(r.guestName, 120),
          companyName: target,
          phone: cleanPhone(r.phone),
          nights: Math.max(0, Math.round(nightsNum)),
          guestsCount: Math.max(1, Math.round(guestsNum)),
          groupPersonPrice: pricing.personPrice > 0 ? pricing.personPrice : 0,
          price: pricing.nightlyRate > 0 ? pricing.nightlyRate : 0,
          discountPercent: 0,
          discountAmount: 0,
          totalAmount: finalGroupTotal,
          paidAmount: finalGroupTotal,
          remainingAmount: 0,
          paymentMethod: 'كروب / شركة',
          notes: cleanText(`${r.notes} [إخلاء جماعي لكروب/شركة: ${target}]`, 700),
          lastModifiedBy: cleanText(r.lastModifiedBy, 500),
          checkedOutBy: stamp,
          totalDisplay: finalGroupTotal > 0 ? String(finalGroupTotal) : 'حساب شركة',
          checkoutDay: extractCheckoutDay(stamp, r.toDate),
          ownerUid: r.ownerUid,
          createdAt: serverTimestamp(),
        });

        const cleanedRoom = emptyCleaningRoomFields(r);
        const {
          id: _id,
          rowIndex: _ri,
          number: _num,
          type: _tp,
          beds: _bd,
          images: _im,
          ownerUid: _ow,
          ...staffReset
        } = buildWritableRoomFields(cleanedRoom);
        batch.update(hotelSubDocRef(hotelId, 'rooms', r.id), staffReset);
        batch.update(hotelSubDocRef(hotelId, 'public_rooms', r.id), {
          status: 'تحت التنظيف',
          isAvailable: false,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      invalidateArchiveCache();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `hotels/${hotelId}/archive`);
    }

    await recordAuditLog({
      action: 'إخلاء كروب جماعي',
      category: 'checkout',
      actorName: sess.name,
      actorRole: sess.role,
      target: target,
      details: `إخلاء ${matched.length} غرفة لكروب/شركة (${target})`,
      hotelId,
      ownerUid: matched[0]?.ownerUid,
    });

    return buildFullAppState(sess);
  },

  async restoreUndoSnapshot(payload: UndoSnapshotPayload): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    if (!payload.type) throw new Error('لا توجد عملية محفوظة للتراجع عنها.');

    const rooms = await readRoomsDocs(hotelId);
    const batch = writeBatch(db);

    const queueRestore = (rowIndex: number, snapshotRoom: RoomData) => {
      const existing = rooms.find((r) => r.rowIndex === rowIndex);
      if (!existing || !snapshotRoom) return;
      const merged: RoomDoc = {
        ...existing,
        ...snapshotRoom,
        id: existing.id,
        rowIndex: existing.rowIndex,
        ownerUid: existing.ownerUid,
      };
      const {
        id: _id,
        rowIndex: _ri,
        number: _num,
        type: _tp,
        beds: _bd,
        images: _im,
        ownerUid: _ow,
        ...staffFields
      } = buildWritableRoomFields(merged);
      batch.update(hotelSubDocRef(hotelId, 'rooms', existing.id), staffFields);
      batch.update(hotelSubDocRef(hotelId, 'public_rooms', existing.id), {
        status: merged.status,
        isAvailable: String(merged.status || '').trim() === 'متاحة',
        hasBooking: Boolean(merged.hasBooking),
        updatedAt: serverTimestamp(),
      });
    };

    if (payload.type === 'room_snapshot' && payload.roomSnapshot) {
      queueRestore(Number(payload.roomSnapshot.rowIndex), payload.roomSnapshot.room);
    } else if (payload.type === 'multi_rooms_snapshot' && Array.isArray(payload.roomsList)) {
      for (const item of payload.roomsList) {
        queueRestore(Number(item.rowIndex), item.room);
      }
      if (payload.companyName && payload.checkoutStamp) {
        const comp = String(payload.companyName).trim();
        const stamp = String(payload.checkoutStamp).trim();
        const archive = await readArchiveDocs(hotelId, true);
        for (const a of archive) {
          if (a.companyName === comp && a.checkedOutBy === stamp) {
            batch.delete(hotelSubDocRef(hotelId, 'archive', a.id));
          }
        }
      }
    }

    try {
      await batch.commit();
      invalidateArchiveCache();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `hotels/${hotelId}/rooms`);
    }

    return buildFullAppState(sess);
  },

  async getArchivedCompanyGroups(): Promise<{ groups: ArchivedGroupSummary[] }> {
    requireHotelSession();
    const archive = await readArchiveDocs(undefined, true);
    const map: Record<string, ArchivedGroupSummary> = {};

    for (const entry of archive) {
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
      g.totalAmount += Number(entry.totalAmount || entry.paidAmount || 0);
      if (entry.fromDate && (!g.fromDate || entry.fromDate < g.fromDate)) g.fromDate = entry.fromDate;
      if (entry.toDate && (!g.toDate || entry.toDate > g.toDate)) g.toDate = entry.toDate;
    }

    const groups = Object.values(map)
      .sort((a, b) => b.checkoutDay.localeCompare(a.checkoutDay))
      .slice(0, 100);
    return { groups };
  },

  async getArchivedCompanyGroupDetails(
    companyNameRaw: string,
    checkoutDayRaw: string
  ): Promise<ArchivedGroupDetails> {
    requireHotelSession();
    const companyName = String(companyNameRaw || '').trim();
    const checkoutDay = String(checkoutDayRaw || '').trim();
    if (!companyName) throw new Error('أدخل اسم الشركة أو الكروب.');

    const archive = await readArchiveDocs(undefined, true);
    const rooms: ArchivedGroupRoomDetail[] = [];

    for (const entry of archive) {
      if (String(entry.companyName || '').trim() !== companyName) continue;
      const entryDay = extractCheckoutDay(entry.checkedOutBy, entry.toDate) || '-';
      if (checkoutDay && entryDay !== checkoutDay) continue;

      const nights =
        Number(entry.nights) || calcNightsBetweenDates(entry.fromDate, entry.toDate);
      const guestsCount = Number(entry.guestsCount) || 1;
      const gp = Number(entry.groupPersonPrice) || 0;
      const nightly = Number(entry.price) || 0;
      const total =
        Number(entry.totalAmount || entry.paidAmount || 0) ||
        nights * (gp > 0 ? gp * guestsCount : nightly);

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
    return { companyName, checkoutDay, rooms };
  },

  async getCheckoutReportByRoom(fromRaw: string, toRaw: string): Promise<CheckoutReportResponse> {
    requireAdminSession();
    const fromStr = cleanDate(fromRaw);
    const toStr = cleanDate(toRaw);
    if (!fromStr || !toStr) throw new Error('صيغة التاريخ غير صالحة.');

    const [roomDocs, archiveDocs] = await Promise.all([readRoomsDocs(), readArchiveDocs(undefined, true)]);

    const stats: Record<string, { room: string; count: number; totalAmount: number }> = {};
    for (const r of roomDocs) {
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

    for (const entry of archiveDocs) {
      const d = extractCheckoutDay(entry.checkedOutBy, entry.toDate);
      if (!entry.roomNumber || !d || d < fromStr || d > toStr) continue;
      const amount = Number(entry.paidAmount || entry.totalAmount || 0);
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

    for (const r of roomDocs) {
      if (r.status !== 'مشغولة' || String(r.companyName || '').trim()) continue;
      const inDay = cleanDate(r.fromDate);
      if (!inDay || inDay < fromStr || inDay > toStr) continue;
      const paid = Math.max(0, Math.round(cleanNum(r.paidAmount)));
      if (paid > 0) {
        const pm = cleanPayMethod(r.paymentMethod, 'نقدي');
        activeAdvanceSummary[pm] = (activeAdvanceSummary[pm] || 0) + paid;
        activeAdvanceTotal += paid;
      }
    }

    const rooms = Object.values(stats).sort((a, b) =>
      a.room.localeCompare(b.room, undefined, { numeric: true })
    );

    return {
      rooms,
      grandTotalCount,
      grandTotalAmount,
      paymentSummary,
      activeAdvanceSummary,
      activeAdvanceTotal,
    };
  },

  async savePlayConfig(config: PlayStoreConfig): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const saved = await persistPlayConfigDoc(
      config,
      {
        actorName: sess.name,
        actorRole: sess.role,
      },
      sess.hotelId
    );
    void saved;
    return buildFullAppState(sess);
  },

  async saveDeveloperPlayConfig(payload: {
    config: PlayStoreConfig;
    devPassword: string;
  }): Promise<{ playConfig: PlayStoreConfig; appState?: AppStateResponse }> {
    await ensureGoogleSignedIn();
    const hotelId = await requireActiveHotelId();
    const priv = await readHotelPrivateDoc(hotelId);
    const candidate = String(payload.devPassword || '').trim();
    const ok = priv.devPasswordHash
      ? await verifyPin(priv.devPasswordHash, candidate)
      : candidate === MANDATORY_DEV_PASSWORD;
    if (!ok) {
      throw new Error('رمز المطور غير صحيح!');
    }

    const playConfig = await persistPlayConfigDoc(
      payload.config,
      {
        actorName: activeSession?.name || 'المطور',
        actorRole: 'ADMIN',
      },
      hotelId
    );

    const refreshedState =
      activeSession && activeSession.role === 'ADMIN' && Date.now() <= activeSession.expiresAt
        ? await buildFullAppState(activeSession)
        : undefined;

    return { playConfig, appState: refreshedState };
  },

  async getAdminFirebaseData(): Promise<AdminFirebaseDataResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const [pub, priv, roomDocs, archiveDocs, employeeDocs, auditDocs] = await Promise.all([
      readHotelPublicDoc(hotelId),
      readHotelPrivateDoc(hotelId),
      readRoomsDocs(hotelId),
      readArchiveDocs(hotelId, true),
      readEmployeesDocs(hotelId),
      readAuditLogsDocs(hotelId),
    ]);

    const rooms: RoomData[] = roomDocs.map((r) => ({
      id: r.id,
      rowIndex: r.rowIndex,
      number: r.number,
      type: r.type,
      beds: r.beds,
      status: r.status,
      fromDate: r.fromDate,
      toDate: r.toDate,
      guestName: r.guestName,
      companyName: r.companyName,
      phone: r.phone,
      nights: r.nights,
      guestsCount: r.guestsCount,
      price: r.price,
      discountPercent: r.discountPercent ?? '',
      discountAmount: r.discountAmount ?? '',
      totalAmount: r.totalAmount ?? '',
      groupPersonPrice: r.groupPersonPrice ?? '',
      paidAmount: r.paidAmount,
      remainingAmount: r.remainingAmount,
      notes: r.notes,
      paymentMethod: r.paymentMethod,
      lastModifiedBy: r.lastModifiedBy,
      images: r.images || [],
      hasBooking: Boolean(r.hasBooking),
      bookingStatus: r.bookingStatus,
      bookingFrom: r.bookingFrom,
      bookingTo: r.bookingTo,
      bookingCustomer: r.bookingCustomer,
      bookingPhone: r.bookingPhone,
      bookingPrice: r.bookingPrice,
      bookingBy: r.bookingBy,
      bookingPayment: r.bookingPayment,
      bookingDeposit: r.bookingDeposit,
    }));
    const employees: EmployeePublic[] = employeeDocs.map((e) => ({ name: e.name }));
    const archive: AdminArchiveRecord[] = [...archiveDocs]
      .map(
        (a): AdminArchiveRecord => ({
          id: a.id,
          roomNumber: a.roomNumber,
          roomType: a.roomType,
          beds: a.beds,
          fromDate: a.fromDate,
          toDate: a.toDate,
          guestName: a.guestName,
          companyName: a.companyName,
          phone: a.phone,
          nights: a.nights,
          guestsCount: a.guestsCount,
          groupPersonPrice: a.groupPersonPrice ? a.groupPersonPrice : '',
          price: a.price ? a.price : '',
          discountPercent: a.discountPercent ? a.discountPercent : '',
          discountAmount: a.discountAmount ? a.discountAmount : '',
          totalAmount: a.totalAmount,
          paidAmount: a.paidAmount,
          remainingAmount: a.remainingAmount,
          paymentMethod: a.paymentMethod,
          notes: a.notes,
          lastModifiedBy: a.lastModifiedBy,
          checkedOutBy: a.checkedOutBy,
          totalDisplay: a.totalDisplay,
          checkoutDay: a.checkoutDay,
        })
      )
      .reverse();

    const normalizeAuditCategory = (rawCat: string, action: string): AuditLogCategory | null => {
      if (rawCat === 'checkin' || rawCat === 'extend' || rawCat === 'checkout' || rawCat === 'booking') {
        return rawCat;
      }
      if (rawCat === 'room') {
        if (action.includes('تمديد')) return 'extend';
        if (action.includes('تسجيل سكن') || action.includes('تسكين')) return 'checkin';
      }
      return null;
    };

    const directLogs: AuditLogRecord[] = auditDocs
      .map((l): AuditLogRecord | null => {
        const cat = normalizeAuditCategory(String(l.category || ''), String(l.action || ''));
        if (!cat) return null;
        return {
          id: l.id,
          action: l.action,
          category: cat,
          actorName: l.actorName,
          actorRole: l.actorRole,
          actorUid: l.actorUid,
          target: l.target,
          details: l.details,
          timestampDisplay: l.timestampDisplay,
          source: 'audit_log',
        };
      })
      .filter((item): item is AuditLogRecord => item !== null);

    const derivedLogs: AuditLogRecord[] = [];
    for (const r of roomDocs) {
      if (r.lastModifiedBy) {
        const steps = r.lastModifiedBy.split('➔').map((s) => s.trim()).filter(Boolean);
        steps.forEach((step, idx) => {
          const isExtend = step.includes('تمديد');
          const isCheckin = step.includes('تسجيل سكن') || step.includes('تسكين');
          if (!isExtend && !isCheckin) return;
          const parsed = parseTrackingToken(step);
          derivedLogs.push({
            id: `drv_rm_${r.id}_${idx}`,
            action: isExtend ? 'تمديد سكن' : 'تسجيل سكن',
            category: isExtend ? 'extend' : 'checkin',
            actorName: parsed.actorName,
            actorRole: parsed.actorName === 'Admin' ? 'ADMIN' : 'EMP',
            actorUid: '',
            target: `غرفة ${r.number}`,
            details: `${parsed.details}${r.guestName ? ` — النزيل: ${r.guestName}` : ''}`,
            timestampDisplay: parsed.timestampDisplay,
            source: 'derived',
          });
        });
      }
      if (r.hasBooking && r.bookingBy) {
        const parsed = parseTrackingToken(r.bookingBy);
        derivedLogs.push({
          id: `drv_bk_${r.id}`,
          action: 'حجز مسبق حالي',
          category: 'booking',
          actorName: parsed.actorName,
          actorRole: parsed.actorName === 'Admin' ? 'ADMIN' : 'EMP',
          actorUid: '',
          target: `غرفة ${r.number}`,
          details: `العميل: ${r.bookingCustomer || '-'} (${r.bookingFrom || '-'} ← ${r.bookingTo || '-'})`,
          timestampDisplay: parsed.timestampDisplay,
          source: 'derived',
        });
      }
    }

    for (const a of archiveDocs) {
      if (a.checkedOutBy) {
        const parsed = parseTrackingToken(a.checkedOutBy);
        derivedLogs.push({
          id: `drv_arc_co_${a.id}`,
          action: 'إخلاء مؤرشف',
          category: 'checkout',
          actorName: parsed.actorName,
          actorRole: parsed.actorName === 'Admin' ? 'ADMIN' : 'EMP',
          actorUid: '',
          target: `غرفة ${a.roomNumber}`,
          details: `النزيل: ${a.guestName || '-'}${a.companyName ? ` (${a.companyName})` : ''} | المبلغ: ${Number(a.totalAmount || 0).toLocaleString()}`,
          timestampDisplay: parsed.timestampDisplay || a.checkoutDay || '',
          source: 'derived',
        });
      }
      if (a.lastModifiedBy) {
        const steps = a.lastModifiedBy.split('➔').map((s) => s.trim()).filter(Boolean);
        steps.forEach((step, idx) => {
          const isExtend = step.includes('تمديد');
          const isCheckin = step.includes('تسجيل سكن') || step.includes('تسكين');
          if (!isExtend && !isCheckin) return;
          const parsed = parseTrackingToken(step);
          derivedLogs.push({
            id: `drv_arc_mod_${a.id}_${idx}`,
            action: isExtend ? 'تمديد سكن مؤرشف' : 'تسجيل سكن مؤرشف',
            category: isExtend ? 'extend' : 'checkin',
            actorName: parsed.actorName,
            actorRole: parsed.actorName === 'Admin' ? 'ADMIN' : 'EMP',
            actorUid: '',
            target: `غرفة ${a.roomNumber}`,
            details: `${parsed.details} — النزيل: ${a.guestName || '-'}`,
            timestampDisplay: parsed.timestampDisplay,
            source: 'derived',
          });
        });
      }
    }

    // Keep all direct audit_logs; only include derived entries whose timestamp+target aren't already in audit_logs
    const existingKeys = new Set(
      directLogs.map((d) => `${d.timestampDisplay.slice(0, 16)}||${d.target}`)
    );
    const mergedLogs = [
      ...directLogs,
      ...derivedLogs.filter(
        (d) => !existingKeys.has(`${d.timestampDisplay.slice(0, 16)}||${d.target}`)
      ),
    ].sort((a, b) => (b.timestampDisplay || '').localeCompare(a.timestampDisplay || ''));

    return {
      projectId: firebaseProjectMeta.projectId,
      databaseId: firebaseProjectMeta.databaseId,
      hotelId,
      ownerEmail: auth.currentUser?.email || pub?.hotelEmail || '',
      licenseActive: priv.licenseActive,
      licenseExpiryDate: priv.licenseExpiryDate,
      auditLogs: mergedLogs,
      archive,
      rooms,
      employees,
    };
  },

  async getDevStatus(): Promise<{ configured: boolean; envControlled: boolean; googleSignedIn: boolean }> {
    if (!isFirebaseConfigured) {
      return { configured: true, envControlled: false, googleSignedIn: false };
    }
    const user = await waitForAuthReady();
    if (!user) {
      return { configured: true, envControlled: false, googleSignedIn: false };
    }
    return {
      configured: true,
      envControlled: false,
      googleSignedIn: true,
    };
  },

  async claimDevPassword(_password: string): Promise<{ success: boolean; message: string }> {
    throw new Error('رمز المطور مثبّت من النظام ولا يمكن تغييره من الواجهة.');
  },

  async checkDeveloperAccess(devPass: string): Promise<{
    success: boolean;
    needsClaim?: boolean;
    expiryDate?: string;
    isActive?: boolean;
    playConfig?: PlayStoreConfig;
    message?: string;
  }> {
    await ensureGoogleSignedIn();
    const hotelId = await requireActiveHotelId();
    const [pub, priv] = await Promise.all([
      readHotelPublicDoc(hotelId),
      readHotelPrivateDoc(hotelId),
    ]);
    const candidate = String(devPass || '').trim();
    let ok = false;
    if (priv.devPasswordHash) {
      ok = await verifyPin(priv.devPasswordHash, candidate);
    } else if (candidate === MANDATORY_DEV_PASSWORD) {
      ok = true;
      try {
        await updateDoc(hotelPrivateRef(hotelId), {
          devPasswordHash: await hashPin(MANDATORY_DEV_PASSWORD),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore
      }
    }

    if (!ok) {
      throw new Error('رمز المطور غير صحيح!');
    }

    const lic = pub
      ? checkLicenseEffective(pub, priv)
      : { expired: !priv.licenseActive, active: priv.licenseActive };
    if (pub) {
      await syncHotelPublicLicenseIfOwner(
        hotelId,
        auth.currentUser?.emailVerified ? auth.currentUser.uid : undefined,
        pub,
        lic
      );
    }
    return {
      success: true,
      expiryDate: priv.licenseExpiryDate,
      isActive: lic.active,
      playConfig: priv.playConfig,
      message: 'تم التحقق بنجاح. يمكنك تعديل فترة التشغيل.',
    };
  },

  async setDeveloperExpiry(payload: {
    newExpiryDate: string;
    devPassword: string;
    isActive: boolean;
  }): Promise<{ success: boolean; message: string }> {
    await ensureGoogleSignedIn();
    const hotelId = await requireActiveHotelId();
    const newExpiryDate = payload.newExpiryDate ? cleanDate(payload.newExpiryDate) : '';
    if (payload.newExpiryDate && !newExpiryDate) {
      throw new Error('صيغة التاريخ غير صالحة.');
    }

    const priv = await readHotelPrivateDoc(hotelId);
    const candidate = String(payload.devPassword || '').trim();
    const ok = priv.devPasswordHash
      ? await verifyPin(priv.devPasswordHash, candidate)
      : candidate === MANDATORY_DEV_PASSWORD;
    if (!ok) {
      throw new Error('رمز المطور غير صحيح!');
    }

    const isActive = payload.isActive !== false;
    const isNowExpired =
      !isActive ||
      (Boolean(newExpiryDate) &&
        !Number.isNaN(new Date(`${newExpiryDate}T23:59:59.999`).getTime()) &&
        Date.now() > new Date(`${newExpiryDate}T23:59:59.999`).getTime());

    try {
      const batch = writeBatch(db);
      batch.update(hotelPrivateRef(hotelId), {
        licenseActive: isActive,
        licenseExpiryDate: newExpiryDate,
        updatedAt: serverTimestamp(),
      });
      batch.update(hotelPublicRef(hotelId), {
        isExpired: isNowExpired,
        isActivated: !isNowExpired,
        expiryMessage: isNowExpired
          ? 'انتهت صلاحية تفعيل النظام. يرجى مراجعة المطور لتجديد الترخيص.'
          : '',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/config`);
    }

    return {
      success: true,
      message: 'تم تحديث إعدادات الترخيص والتشغيل بنجاح!',
    };
  },

  async fetchMediaUrl(urlOrRef: string): Promise<string> {
    if (!urlOrRef) return '';
    if (urlOrRef.startsWith('media:')) {
      const hotelId = cachedHotelId || (await resolveActiveHotelId());
      if (!hotelId) return '';
      return resolveMediaRef(urlOrRef, hotelId);
    }
    return urlOrRef;
  },
};

export { PAY_METHODS, ROOM_TYPES };
