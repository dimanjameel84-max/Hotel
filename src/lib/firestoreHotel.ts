import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  AdminArchiveRecord,
  AdminFirebaseDataResponse,
  AppStateResponse,
  ArchivedGroupDetails,
  ArchivedGroupRoomDetail,
  ArchivedGroupSummary,
  AuditLogCategory,
  AuditLogRecord,
  CheckoutReportResponse,
  EmployeeAccessRole,
  EmployeePublic,
  ExpenseCategorySummary,
  ExpenseRecord,
  HrEntry,
  HrEntryKind,
  KnownGuest,
  PaymentMethod,
  PlayStoreConfig,
  PublicRoomData,
  PublicStateResponse,
  RoomData,
  RoomStatus,
  RoomType,
  TrustedBrowserInfo,
  TrustedBrowsersResponse,
  UndoSnapshotPayload,
  UserRole,
  VoucherRecord,
} from '../types';
import { generateSafeId, hashPin, verifyPin } from './crypto';
import {
  auth,
  db,
  firebaseProjectMeta,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  probeServerReachability,
  signInWithGoogle,
  isAuthReadyConfirmed,
  signOutGoogle,
  waitForAuthReady,
} from './firebase';
import {
  getPersistedPublicMedia,
  setPersistedPublicMedia,
} from './mediaPersistCache';
import { isRemoteHttpUrl, tryUploadDataUrlToStorage } from './firebaseStorageMedia';
import {
  CollectionTtlCache,
  fetchOrderedPage,
  subscribeOrderedCollection,
  tsMillis,
  type PageCursor,
} from './firestoreQueries';
import {
  buildUpdatedTrustedBrowserRecord,
  clearPersistedSessionMeta,
  clearTrustedBrowserRecord,
  detectBrowserLabel,
  hasTrustedAccountForRole,
  isRevokedByCentralRecord,
  isTrustedBrowserRecordValid,
  loadPersistedSessionMeta,
  loadTrustedBrowserRecord,
  parseTrustedBrowserEntry,
  savePersistedSessionMeta,
  saveTrustedBrowserRecord,
  serializeTrustedBrowserEntry,
} from './sessionPersistence';
import {
  calcNightsBetweenDates,
  collectHotelUniquePhones,
  compareRoomNumbers,
  computeStayPricing,
  convertLocalizedDigits,
  normalizeBedsFormula,
  normalizeMapUrl,
  normalizePaymentMethod,
  PROGRAM_ICON_URL,
} from './utils';
import {
  cacheHotelAppState,
  cacheHotelPublicState,
  isBrowserOffline,
  loadCachedPublicState,
  loadProjectedAppState,
  queueHotelMutation,
  savePendingOfflineImage,
  shouldFallbackOffline,
} from './offlineHotelHelpers';
import {
  applyPendingOpsToAppState,
  detectRoomMutationConflict,
  makeRoomConflictSnapshot,
  type OfflineMediaRecord,
  type OfflineOperation,
  type RoomConflictSnapshot,
} from './offlineSyncCore';
import {
  initOfflineSyncEngine,
  markServerReachable,
  markServerUnreachable,
  registerOfflineSyncHandlers,
  setOfflineSyncHotel,
  SyncConflictError,
} from './offlineSyncEngine';
import {
  getOrCreateDeviceId,
  listOperations,
  loadArchiveSnapshot,
  loadOfflineAuthCache,
  saveArchiveSnapshot,
  saveOfflineAuthCache,
} from './offlineDb';

const DEFAULT_PLAY_CONFIG: PlayStoreConfig = {
  packageName: 'com.rtm.hotel',
  sha256Fingerprints: [],
  appName: 'RTM لإدارة الفنادق',
  shortName: 'RTM',
  versionName: '1.0.0',
};

function normalizePlayConfigBrand(cfg?: PlayStoreConfig | null): PlayStoreConfig {
  const base = cfg || DEFAULT_PLAY_CONFIG;
  const rawAppName = String(base.appName || '').trim();
  const rawShortName = String(base.shortName || '').trim();
  return {
    ...DEFAULT_PLAY_CONFIG,
    ...base,
    appName: rawAppName ? rawAppName.replace(/rTm/g, 'RTM') : DEFAULT_PLAY_CONFIG.appName,
    shortName: rawShortName ? rawShortName.replace(/rTm/g, 'RTM') : DEFAULT_PLAY_CONFIG.shortName,
  };
}

function resolveRefWithMap(val: string, mediaRefMap?: Record<string, string>): string {
  const s = String(val || '').trim();
  if (!s) return '';
  if (s.startsWith('local-media:') && mediaRefMap && mediaRefMap[s]) {
    return mediaRefMap[s];
  }
  return s;
}

function resolveRefListWithMap(items: unknown, mediaRefMap?: Record<string, string>): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((it) => resolveRefWithMap(String(it || ''), mediaRefMap))
    .map((it) => (it.startsWith('local-media:') ? '' : cleanExternalOrRefUrl(it)))
    .filter(Boolean);
}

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

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const STAFF_AUTH_CACHE_TTL_MS = 60 * 1000;
const TICKET_TTL_MS = 10 * 60 * 1000;
const INITIAL_TRIAL_DAYS = 15;
const SYSTEM_DEVELOPER_EMAIL = 'agreenday83@gmail.com';
const MAX_MEDIA_CACHE_ENTRIES = 200;

function isSystemDeveloperEmail(email?: string | null): boolean {
  return String(email || '').trim().toLowerCase() === SYSTEM_DEVELOPER_EMAIL;
}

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
  rememberBrowser?: boolean;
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
  expenseCategories?: string[];
  hideLoginButton?: boolean;
  hideServicesButton?: boolean;
  ownerUid: string;
  nextRowCounter: number;
  updatedAt?: Timestamp;
}

interface HotelPrivateDoc {
  adminPasswordHash: string;
  devPasswordHash: string;
  licenseActive: boolean;
  licenseExpiryDate: string;
  taxPercent?: number;
  playConfig: PlayStoreConfig;
  trustedBrowsers?: string[];
  revokedBrowserIds?: string[];
  minTrustEpoch?: number;
  ownerUid: string;
  updatedAt?: Timestamp;
}

interface EmployeeDoc {
  id: string;
  name: string;
  passwordHash: string;
  salary?: number;
  accessRole?: EmployeeAccessRole;
  ownerUid: string;
}

function normalizeEmployeeAccessRole(raw: unknown): EmployeeAccessRole | undefined {
  const val = String(raw || '').trim();
  if (val === 'full' || val === 'reception' || val === 'housekeeping' || val === 'accountant') {
    return val;
  }
  return undefined;
}

interface ExpenseDoc {
  id: string;
  category: string;
  amount: number;
  expenseDate: string;
  note: string;
  recordedBy?: string;
  voucherId?: string;
  ownerUid: string;
}

interface VoucherDoc {
  id: string;
  voucherNumber: string;
  partyName: string;
  category: string;
  amount: number;
  voucherDate: string;
  note: string;
  recordedBy: string;
  linkedExpenseId: string;
  ownerUid: string;
}

interface HrEntryDoc {
  id: string;
  employeeName: string;
  kind: HrEntryKind;
  amount: number;
  leaveDays: number;
  fromDate: string;
  toDate: string;
  entryDate: string;
  note: string;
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
  latePenalty?: number;
  fines?: number;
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
let offlineVerifiedSession: { uid: string; hotelId: string; deviceId: string } | null = null;
let lastRevocationCheckAt = 0;
const actorTickets = new Map<string, ActorTicket>();
const mediaCache = new Map<string, string>();
const inFlightMediaReads = new Map<string, Promise<string>>();
let lastAuthCacheFingerprint = '';
let sessionExpiredHandler: (() => void) | null = null;
let cachedHotelId = '';
let cachedOwnerUid = '';
let cachedLicenseActive = true;
let cachedLicenseExpiryDate = '';

function setMediaCacheEntry(key: string, value: string): void {
  if (!key || !value) return;
  if (mediaCache.has(key)) {
    mediaCache.delete(key);
  } else if (mediaCache.size >= MAX_MEDIA_CACHE_ENTRIES) {
    const oldestKey = mediaCache.keys().next().value;
    if (oldestKey !== undefined) mediaCache.delete(oldestKey);
  }
  mediaCache.set(key, value);
}

function arraysEqual(a: readonly string[] | undefined, b: readonly string[]): boolean {
  if (!Array.isArray(a) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function isCachedLicenseExpired(): boolean {
  if (!cachedLicenseActive) return true;
  if (!cachedLicenseExpiryDate) return false;
  const exp = new Date(`${cachedLicenseExpiryDate}T23:59:59.999`);
  return !Number.isNaN(exp.getTime()) && Date.now() > exp.getTime();
}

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
  offlineVerifiedSession = null;
  clearPersistedSessionMeta();
  actorTickets.clear();
  mediaCache.clear();
  inFlightMediaReads.clear();
  staffAuthCache.clear();
  staffAuthInFlight.clear();
  lastAuthCacheFingerprint = '';
  cachedHotelId = '';
  cachedOwnerUid = '';
  cachedLicenseActive = true;
  cachedLicenseExpiryDate = '';
  cachedArchiveState = null;
  invalidateFinancialCaches();
}

function setActiveSession(sess: HotelSession): void {
  activeSession = sess;
  const uid = auth.currentUser?.uid || (offlineVerifiedSession?.hotelId === sess.hotelId ? offlineVerifiedSession.uid : '');
  if (uid) {
    savePersistedSessionMeta({
      uid,
      hotelId: sess.hotelId,
      role: sess.role,
      name: sess.name,
      expiresAt: sess.expiresAt,
      remember: sess.rememberBrowser === true,
    });
  }
}

async function enforceRemoteBrowserTrust(
  hotelId: string,
  priv: HotelPrivateDoc | null | undefined,
  opts?: { notifySessionExpired?: boolean }
): Promise<boolean> {
  if (!hotelId || !priv) return false;
  const localTrust = loadTrustedBrowserRecord();
  if (!localTrust || localTrust.hotelId !== hotelId) return false;
  const deviceId = await getOrCreateDeviceId().catch(() => '');
  if (deviceId && localTrust.deviceId !== deviceId) return false;
  if (!isRevokedByCentralRecord(localTrust, priv)) return false;

  clearTrustedBrowserRecord();
  const hadActiveSession = Boolean(activeSession && activeSession.hotelId === hotelId);
  activeSession = null;
  offlineVerifiedSession = null;
  clearPersistedSessionMeta();
  actorTickets.clear();
  if (hadActiveSession && opts?.notifySessionExpired !== false && sessionExpiredHandler) {
    sessionExpiredHandler();
  }
  return true;
}

async function checkCentralBrowserRevocationOnReconnect(hotelId: string): Promise<void> {
  if (!hotelId || isBrowserOffline() || !isFirebaseConfigured) return;
  const now = Date.now();
  if (now - lastRevocationCheckAt < 3000) return;
  lastRevocationCheckAt = now;

  const user = await waitForAuthReady().catch(() => null);
  if (!user || !user.emailVerified) return;

  const localTrust = loadTrustedBrowserRecord();
  const matchesActive = Boolean(activeSession && activeSession.hotelId === hotelId);
  if ((!localTrust || localTrust.hotelId !== hotelId) && !matchesActive) return;

  try {
    const snap = await getDocFromServer(hotelPrivateRef(hotelId));
    if (!snap.exists()) return;
    const priv = snap.data() as HotelPrivateDoc;
    await enforceRemoteBrowserTrust(hotelId, priv, { notifySessionExpired: true });
    // Keep local license status synchronized on reconnect as well
    if (localTrust && localTrust.hotelId === hotelId) {
      const cache = await loadOfflineAuthCache(hotelId);
      if (cache) {
        void saveOfflineAuthCache(hotelId, {
          ...cache,
          licenseActive: priv.licenseActive,
          licenseExpiryDate: priv.licenseExpiryDate || '',
          ownerUid: priv.ownerUid || cache.ownerUid,
          updatedAt: Date.now(),
        });
      }
    }
  } catch {
    // ignore transient network errors during background reconnect check
  }
}

export async function getTrustedBrowserStatus(providedHotelId?: string): Promise<{
  trusted: boolean;
  hotelId: string;
  email: string;
  deviceId: string;
  accounts: Array<{ role: UserRole; name: string }>;
}> {
  const trust = loadTrustedBrowserRecord();
  const deviceId = await getOrCreateDeviceId().catch(() => '');
  if (!trust || !deviceId) {
    return { trusted: false, hotelId: '', email: '', deviceId, accounts: [] };
  }
  const expectedHotel = isValidTenantId(providedHotelId)
    ? providedHotelId
    : readHotelIdFromUrl() || trust.hotelId;
  const valid = isTrustedBrowserRecordValid(trust, { deviceId, hotelId: expectedHotel });
  if (!valid) {
    return { trusted: false, hotelId: '', email: '', deviceId, accounts: [] };
  }
  return {
    trusted: true,
    hotelId: trust.hotelId,
    email: trust.email || '',
    deviceId: trust.deviceId,
    accounts: trust.accounts.map((a) => ({ role: a.role, name: a.name })),
  };
}

function checkCachedLicenseStatus(params: {
  cache?: { licenseActive?: boolean; licenseExpiryDate?: string } | null;
  appState?: AppStateResponse | null;
  pub?: PublicStateResponse | null;
}): { expired: boolean; active: boolean; message: string } {
  const defaultMsg =
    'انتهت صلاحية تفعيل النظام. يرجى التواصل مع واتساب النظام (009647701608277) لتجديد الترخيص.';

  const checkExpiryDate = (expiryDate?: string): boolean => {
    if (!expiryDate) return false;
    const exp = new Date(`${expiryDate}T23:59:59.999`);
    return !Number.isNaN(exp.getTime()) && Date.now() > exp.getTime();
  };

  if (params.cache && typeof params.cache.licenseActive === 'boolean') {
    if (!params.cache.licenseActive || checkExpiryDate(params.cache.licenseExpiryDate)) {
      return { expired: true, active: false, message: defaultMsg };
    }
    return { expired: false, active: true, message: '' };
  }
  if (params.appState && typeof params.appState.licenseActive === 'boolean') {
    if (!params.appState.licenseActive || checkExpiryDate(params.appState.licenseExpiryDate)) {
      return { expired: true, active: false, message: params.appState.message || defaultMsg };
    }
    return { expired: false, active: true, message: '' };
  }
  if (params.pub && (params.pub.isExpired || params.pub.isActivated === false)) {
    return { expired: true, active: false, message: params.pub.message || defaultMsg };
  }
  return { expired: false, active: true, message: '' };
}

const staffAuthCache = new Map<string, { authorized: boolean; expiresAt: number }>();
const staffAuthInFlight = new Map<string, Promise<boolean>>();

async function checkStaffAuthorizationInternal(
  hotelId: string,
  userUid: string
): Promise<{ authorized: boolean; networkError: boolean }> {
  let sawNetworkError = false;
  let checkedPublicDoc = false;
  const isNetworkLikeError = (err: unknown): boolean => {
    const code = String((err as { code?: string })?.code || '').toLowerCase();
    const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
    if (code === 'permission-denied' || msg.includes('permission-denied') || msg.includes('permission_denied')) {
      return false;
    }
    return (
      isBrowserOffline() ||
      code === 'unavailable' ||
      code === 'deadline-exceeded' ||
      msg.includes('offline') ||
      msg.includes('network') ||
      msg.includes('unavailable') ||
      msg.includes('failed to fetch')
    );
  };

  if (hotelId === userUid) {
    checkedPublicDoc = true;
    try {
      const pub = await readHotelPublicDoc(hotelId);
      if (pub?.isSetup && pub.ownerUid === userUid) {
        return { authorized: true, networkError: false };
      }
    } catch (err) {
      if (isNetworkLikeError(err)) sawNetworkError = true;
    }
  }

  try {
    const rootSnap = await getDoc(hotelRootRef(hotelId));
    if (rootSnap.exists() && rootSnap.data().ownerUid === userUid) {
      return { authorized: true, networkError: false };
    }
  } catch (err) {
    if (isNetworkLikeError(err)) sawNetworkError = true;
  }

  try {
    const staffSnap = await getDoc(hotelStaffRef(hotelId, userUid));
    if (staffSnap.exists()) {
      return { authorized: true, networkError: false };
    }
  } catch (err) {
    if (isNetworkLikeError(err)) sawNetworkError = true;
  }

  if (!checkedPublicDoc) {
    try {
      const pub = await readHotelPublicDoc(hotelId);
      if (pub?.isSetup && pub.ownerUid === userUid) {
        return { authorized: true, networkError: false };
      }
    } catch (err) {
      if (isNetworkLikeError(err)) sawNetworkError = true;
    }
  }

  return { authorized: false, networkError: sawNetworkError };
}

export async function tryRestoreSession(): Promise<{
  restored: boolean;
  role?: UserRole;
  name?: string;
  hotelId?: string;
  email?: string;
  token?: string;
}> {
  const meta = loadPersistedSessionMeta();
  if (!meta) return { restored: false };
  const urlHotelId = readHotelIdFromUrl();
  if (urlHotelId && urlHotelId !== meta.hotelId) {
    return { restored: false };
  }
  const user = await waitForAuthReady();
  if (!user) {
    // Only clear stored session when Firebase Auth definitively confirmed sign-out.
    if (isAuthReadyConfirmed()) {
      clearPersistedSessionMeta();
    }
    return { restored: false };
  }
  if (!user.emailVerified || user.uid !== meta.uid) {
    clearPersistedSessionMeta();
    return { restored: false };
  }

  const cacheKey = `${user.uid}:${meta.hotelId}`;
  const cachedAuth = staffAuthCache.get(cacheKey);
  let authorized = false;
  let networkError = false;
  if (cachedAuth && Date.now() < cachedAuth.expiresAt) {
    authorized = cachedAuth.authorized;
  } else if (isBrowserOffline()) {
    networkError = true;
  } else {
    const res = await checkStaffAuthorizationInternal(meta.hotelId, user.uid).catch(() => ({
      authorized: false,
      networkError: true,
    }));
    authorized = res.authorized;
    networkError = res.networkError;
    if (!networkError) {
      staffAuthCache.set(cacheKey, {
        authorized,
        expiresAt: Date.now() + STAFF_AUTH_CACHE_TTL_MS,
      });
    }
  }

  if (!authorized && !networkError) {
    clearPersistedSessionMeta();
    return { restored: false };
  }

  // Enforce central revocation immediately when restoring online
  if (!isBrowserOffline() && !networkError) {
    try {
      const privSnap = await getDocFromServer(hotelPrivateRef(meta.hotelId));
      if (privSnap.exists()) {
        const revoked = await enforceRemoteBrowserTrust(
          meta.hotelId,
          privSnap.data() as HotelPrivateDoc,
          { notifySessionExpired: false }
        );
        if (revoked) {
          return { restored: false };
        }
      }
    } catch {
      // ignore transient network failures; local trust remains intact until next online check
    }
  } else {
    const localTrust = loadTrustedBrowserRecord();
    if (localTrust && localTrust.hotelId === meta.hotelId && localTrust.revoked) {
      clearPersistedSessionMeta();
      clearTrustedBrowserRecord();
      return { restored: false };
    }
  }

  const token = generateSafeId('sess');
  activeSession = {
    token,
    hotelId: meta.hotelId,
    role: meta.role,
    name: meta.name,
    expiresAt: Date.now() + SESSION_TTL_MS,
    rememberBrowser: meta.remember === true,
  };
  savePersistedSessionMeta({
    uid: user.uid,
    hotelId: meta.hotelId,
    role: meta.role,
    name: meta.name,
    expiresAt: activeSession.expiresAt,
    remember: activeSession.rememberBrowser,
  });
  return {
    restored: true,
    role: meta.role,
    name: meta.name,
    hotelId: meta.hotelId,
    email: user.email || '',
    token,
  };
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

const RASTER_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\r\n]+$/;

function clampArchiveInt(v: unknown, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampArchiveMoney(v: unknown, max = 1000000000): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(max, Math.round(n * 100) / 100));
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
  const hasOfflineVerified = Boolean(
    activeSession &&
      offlineVerifiedSession &&
      offlineVerifiedSession.hotelId === activeSession.hotelId
  );
  if (!activeSession || Date.now() > activeSession.expiresAt || (!auth.currentUser && !hasOfflineVerified)) {
    activeSession = null;
    offlineVerifiedSession = null;
    clearPersistedSessionMeta();
    if (sessionExpiredHandler) sessionExpiredHandler();
    throw new Error('SESSION_EXPIRED');
  }
  if (isCachedLicenseExpired()) {
    throw new Error('انتهت صلاحية تفعيل النظام. يرجى التواصل مع واتساب النظام (009647701608277) لتجديد الترخيص.');
  }
  activeSession.expiresAt = Date.now() + SESSION_TTL_MS;
  const uid = auth.currentUser?.uid || offlineVerifiedSession?.uid || '';
  if (uid) {
    savePersistedSessionMeta({
      uid,
      hotelId: activeSession.hotelId,
      role: activeSession.role,
      name: activeSession.name,
      expiresAt: activeSession.expiresAt,
      remember: activeSession.rememberBrowser === true,
    });
  }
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
  if ((raw.startsWith('/') && !raw.startsWith('//')) || raw.startsWith('https://') || raw.startsWith('http://')) {
    return raw.slice(0, 800);
  }
  if (!raw.startsWith('data:image/')) return '';
  if (raw.length < 22 || !RASTER_IMAGE_DATA_URL_RE.test(raw)) {
    throw new Error('صيغة الصورة غير مدعومة. يرجى اختيار PNG أو JPG أو WebP أو GIF.');
  }
  if (raw.length > 395000) {
    throw new Error('حجم الصورة كبير جداً. يرجى اختيار صورة أصغر.');
  }
  if (isBrowserOffline()) {
    return savePendingOfflineImage(hotelId, scope, raw);
  }

  const mediaId = generateSafeId('med');

  // Prefer Firebase Storage to avoid storing base64 blobs inside Firestore docs.
  // Falls back cleanly to hotel_media if Storage bucket/rules are not yet enabled.
  const storageUrl = await tryUploadDataUrlToStorage({
    hotelId,
    mediaId,
    scope,
    dataUrl: raw,
  });
  if (storageUrl) {
    return storageUrl;
  }

  const path = `hotels/${hotelId}/hotel_media/${mediaId}`;
  try {
    await setDoc(hotelSubDocRef(hotelId, 'hotel_media', mediaId), {
      id: mediaId,
      scope,
      dataUrl: raw,
      ownerUid,
      createdAt: serverTimestamp(),
    });
    setMediaCacheEntry(`${hotelId}::${mediaId}`, raw);
    if (scope === 'public') {
      void setPersistedPublicMedia(`${hotelId}::${mediaId}`, raw);
    }
    return `media:${mediaId}`;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

async function resolveMediaRef(refOrUrl: string, hotelId: string): Promise<string> {
  const raw = String(refOrUrl || '').trim();
  if (!raw) return '';
  if (isRemoteHttpUrl(raw)) return raw;
  if (!raw.startsWith('media:')) return raw;
  const mediaId = raw.slice(6).trim();
  if (!mediaId || !hotelId) return '';
  const cacheKey = `${hotelId}::${mediaId}`;
  const cached = mediaCache.get(cacheKey);
  if (cached) return cached;

  const pending = inFlightMediaReads.get(cacheKey);
  if (pending) return pending;

  const task = (async (): Promise<string> => {
    const persisted = await getPersistedPublicMedia(cacheKey);
    if (persisted) {
      setMediaCacheEntry(cacheKey, persisted);
      return persisted;
    }

    try {
      const snap = await getDoc(hotelSubDocRef(hotelId, 'hotel_media', mediaId));
      if (!snap.exists()) return '';
      const snapData = snap.data();
      const dataUrl = String(snapData.dataUrl || '');
      if (dataUrl) {
        setMediaCacheEntry(cacheKey, dataUrl);
        if (snapData.scope === 'public') {
          void setPersistedPublicMedia(cacheKey, dataUrl);
        }
      }
      return dataUrl;
    } catch {
      return '';
    } finally {
      inFlightMediaReads.delete(cacheKey);
    }
  })();

  inFlightMediaReads.set(cacheKey, task);
  return task;
}

async function persistMediaRefList(
  items: string[],
  hotelId: string,
  ownerUid: string,
  maxItems: number
): Promise<string[]> {
  const result: string[] = [];
  const cachePrefix = `${hotelId}::`;
  for (const item of items.slice(0, maxItems)) {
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
      result.push(
        matchedId
          ? `media:${matchedId}`
          : await persistMediaIfDataUrl(val, 'public', hotelId, ownerUid)
      );
    } else {
      const clean = cleanExternalOrRefUrl(val);
      if (clean) result.push(clean);
    }
  }
  return result.slice(0, maxItems);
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
    const exactEmail = String(email || '').trim().slice(0, 160);
    const nextDisplayName = cleanText(displayName || exactEmail, 120);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        email: exactEmail,
        displayName: nextDisplayName,
        hotelId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data() as { email?: string; displayName?: string };
      if (
        String(existing.email || '') !== exactEmail ||
        String(existing.displayName || '') !== nextDisplayName
      ) {
        await updateDoc(ref, {
          email: exactEmail,
          displayName: nextDisplayName,
          updatedAt: serverTimestamp(),
        });
      }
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
  if (!user) {
    if (isBrowserOffline()) {
      const trust = loadTrustedBrowserRecord();
      if (trust && isValidTenantId(trust.hotelId)) {
        cachedHotelId = trust.hotelId;
        return trust.hotelId;
      }
    }
    return '';
  }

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

  if (isBrowserOffline()) {
    const trust = loadTrustedBrowserRecord();
    if (trust && trust.uid === user.uid && isValidTenantId(trust.hotelId)) {
      cachedHotelId = trust.hotelId;
      return trust.hotelId;
    }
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
    if (isBrowserOffline()) {
      const trustStatus = await getTrustedBrowserStatus();
      if (trustStatus.trusted) {
        const trust = loadTrustedBrowserRecord();
        if (trust) {
          return {
            signedIn: true,
            uid: trust.uid,
            email: trust.email || '',
            displayName: trust.email || '',
            authorized: true,
          };
        }
      }
    }
    return { signedIn: false, uid: '', email: '', displayName: '', authorized: false };
  }
  let authorized = await isCurrentUserAuthorizedStaff();
  if (!authorized && isBrowserOffline()) {
    const trust = loadTrustedBrowserRecord();
    const deviceId = await getOrCreateDeviceId().catch(() => '');
    const hotelId = await resolveActiveHotelId().catch(() => '');
    if (
      trust &&
      isTrustedBrowserRecordValid(trust, {
        deviceId,
        hotelId: hotelId || trust.hotelId,
        uid: user.uid,
      })
    ) {
      authorized = true;
    }
  }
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
  staffAuthCache.clear();
  staffAuthInFlight.clear();
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email || '',
  };
}

async function ensureVerifiedDeveloper(): Promise<{
  uid: string;
  email: string;
  displayName: string;
}> {
  const devUser = await ensureGoogleSignedIn();
  const current = auth.currentUser;
  if (!current?.emailVerified || !isSystemDeveloperEmail(devUser.email)) {
    throw new Error('حساب Google الحالي غير مخوّل لإدارة التراخيص.');
  }
  return devUser;
}

export async function switchGoogleAccount(): Promise<{
  uid: string;
  email: string;
  displayName: string;
  authorized: boolean;
}> {
  clearActiveSessionToken();
  clearTrustedBrowserRecord();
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

export async function switchDeveloperGoogleAccount(): Promise<{
  uid: string;
  email: string;
  isDeveloper: boolean;
}> {
  const user = await signInWithGoogle();
  return {
    uid: user.uid,
    email: user.email || '',
    isDeveloper: Boolean(user.emailVerified && isSystemDeveloperEmail(user.email)),
  };
}

export async function isCurrentUserAuthorizedStaff(providedHotelId?: string): Promise<boolean> {
  if (!isFirebaseConfigured) return false;
  const user = await waitForAuthReady();
  if (!user || !user.emailVerified) return false;

  const hotelId = await resolveActiveHotelId(providedHotelId);
  if (!hotelId) return false;

  const cacheKey = `${user.uid}:${hotelId}`;
  const cached = staffAuthCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.authorized;
  }

  const existing = staffAuthInFlight.get(cacheKey);
  if (existing) {
    return existing;
  }

  const pending = checkStaffAuthorizationInternal(hotelId, user.uid)
    .then(({ authorized, networkError }) => {
      if (!networkError) {
        staffAuthCache.set(cacheKey, {
          authorized,
          expiresAt: Date.now() + STAFF_AUTH_CACHE_TTL_MS,
        });
      }
      return authorized;
    })
    .finally(() => {
      staffAuthInFlight.delete(cacheKey);
    });

  staffAuthInFlight.set(cacheKey, pending);
  return pending;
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
    const page = await fetchOrderedPage<RoomDoc>(hotelColRef(hotelId, 'rooms'), 'rooms_rowIndex', {
      ownerUid: resolvedOwner,
      orderField: 'rowIndex',
      orderDirection: 'asc',
      pageSize: 300,
      sortFallback: (a, b) => Number(a.rowIndex || 0) - Number(b.rowIndex || 0),
    });
    return page.items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

const ARCHIVE_CACHE_TTL_MS = 60 * 1000;
const FINANCIAL_CACHE_TTL_MS = 60 * 1000;
const DEFAULT_ARCHIVE_PAGE_SIZE = 200;
const DEFAULT_FINANCIAL_PAGE_SIZE = 150;
const DEFAULT_AUDIT_PAGE_SIZE = 150;

let cachedArchiveState: {
  hotelId: string;
  ownerUid: string;
  fetchedAt: number;
  docs: ArchiveDoc[];
  lastDoc: PageCursor;
  hasMore: boolean;
} | null = null;

const expensesCache = new CollectionTtlCache<ExpenseDoc>(FINANCIAL_CACHE_TTL_MS);
const hrEntriesCache = new CollectionTtlCache<HrEntryDoc>(FINANCIAL_CACHE_TTL_MS);
const vouchersCache = new CollectionTtlCache<VoucherDoc>(FINANCIAL_CACHE_TTL_MS);
const auditLogsCache = new CollectionTtlCache<AuditLogDoc>(FINANCIAL_CACHE_TTL_MS);

function invalidateArchiveCache() {
  cachedArchiveState = null;
}

function invalidateFinancialCaches() {
  expensesCache.invalidate();
  hrEntriesCache.invalidate();
  vouchersCache.invalidate();
  auditLogsCache.invalidate();
}

async function readArchiveDocs(
  providedHotelId?: string,
  forceRefresh = false,
  pageSize = DEFAULT_ARCHIVE_PAGE_SIZE
): Promise<ArchiveDoc[]> {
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
    const page = await fetchOrderedPage<ArchiveDoc>(hotelColRef(hotelId, 'archive'), 'archive_createdAt', {
      ownerUid: resolvedOwner,
      orderField: 'createdAt',
      orderDirection: 'desc',
      pageSize,
      sortFallback: (a, b) => {
        const diff = tsMillis(b.createdAt) - tsMillis(a.createdAt);
        if (diff !== 0) return diff;
        return String(b.checkoutDay || '').localeCompare(String(a.checkoutDay || ''));
      },
    });
    cachedArchiveState = {
      hotelId,
      ownerUid: resolvedOwner,
      fetchedAt: Date.now(),
      docs: page.items,
      lastDoc: page.lastDoc,
      hasMore: page.hasMore,
    };
    void saveArchiveSnapshot(hotelId, page.items);
    return page.items;
  } catch (err) {
    if (shouldFallbackOffline(err)) {
      const localArc = await loadArchiveSnapshot<ArchiveDoc>(hotelId);
      if (localArc) return localArc;
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function readMoreArchiveDocs(
  providedHotelId?: string,
  pageSize = DEFAULT_ARCHIVE_PAGE_SIZE
): Promise<{ docs: ArchiveDoc[]; hasMore: boolean }> {
  const hotelId = await requireActiveHotelId(providedHotelId);
  const resolvedOwner = await resolveHotelOwnerUid(hotelId);
  if (
    !cachedArchiveState ||
    cachedArchiveState.hotelId !== hotelId ||
    cachedArchiveState.ownerUid !== resolvedOwner
  ) {
    const docs = await readArchiveDocs(hotelId, true, pageSize);
    return { docs, hasMore: Boolean(cachedArchiveState?.hasMore) };
  }
  if (!cachedArchiveState.hasMore || !cachedArchiveState.lastDoc) {
    return { docs: cachedArchiveState.docs, hasMore: false };
  }
  const page = await fetchOrderedPage<ArchiveDoc>(hotelColRef(hotelId, 'archive'), 'archive_createdAt', {
    ownerUid: resolvedOwner,
    orderField: 'createdAt',
    orderDirection: 'desc',
    pageSize,
    cursor: cachedArchiveState.lastDoc,
  });
  const seen = new Set(cachedArchiveState.docs.map((d) => d.id));
  const merged = [...cachedArchiveState.docs];
  for (const item of page.items) {
    if (!seen.has(item.id)) {
      merged.push(item);
      seen.add(item.id);
    }
  }
  cachedArchiveState = {
    hotelId,
    ownerUid: resolvedOwner,
    fetchedAt: Date.now(),
    docs: merged,
    lastDoc: page.lastDoc,
    hasMore: page.hasMore,
  };
  void saveArchiveSnapshot(hotelId, merged);
  return { docs: merged, hasMore: page.hasMore };
}

function buildAuditLogPayload(params: {
  id: string;
  action: string;
  category: AuditLogCategory;
  actorName: string;
  actorRole: UserRole;
  actorUid: string;
  target: string;
  details: string;
  ownerUid: string;
}) {
  return {
    id: params.id,
    action: cleanText(params.action, 60) || 'عملية',
    category: params.category,
    actorName: cleanText(params.actorName, 80) || 'System',
    actorRole: params.actorRole,
    actorUid: params.actorUid,
    target: cleanText(params.target, 120),
    details: cleanText(params.details, 600),
    timestampDisplay: formatTimestamp(),
    ownerUid: params.ownerUid,
    createdAt: serverTimestamp(),
  };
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
    await setDoc(
      hotelSubDocRef(hotelId, 'audit_logs', logId),
      buildAuditLogPayload({
        id: logId,
        action: params.action,
        category: params.category,
        actorName: params.actorName,
        actorRole: params.actorRole,
        actorUid: uid,
        target: params.target,
        details: params.details,
        ownerUid,
      })
    );
    auditLogsCache.invalidate();
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

async function readAuditLogsDocs(
  providedHotelId?: string,
  forceRefresh = false,
  pageSize = DEFAULT_AUDIT_PAGE_SIZE
): Promise<AuditLogDoc[]> {
  const hotelId = await requireActiveHotelId(providedHotelId);
  const resolvedOwner = await resolveHotelOwnerUid(hotelId);
  const cached = !forceRefresh ? auditLogsCache.get(hotelId, resolvedOwner) : null;
  if (cached) return cached.items;
  const path = `hotels/${hotelId}/audit_logs`;
  try {
    const page = await fetchOrderedPage<AuditLogDoc>(
      hotelColRef(hotelId, 'audit_logs'),
      'audit_logs_createdAt',
      {
        ownerUid: resolvedOwner,
        orderField: 'createdAt',
        orderDirection: 'desc',
        pageSize,
        sortFallback: (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt),
      }
    );
    auditLogsCache.set(hotelId, resolvedOwner, page.items, page.lastDoc, page.hasMore);
    return page.items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function readExpensesDocs(
  providedHotelId?: string,
  forceRefresh = false,
  pageSize = DEFAULT_FINANCIAL_PAGE_SIZE
): Promise<ExpenseDoc[]> {
  const hotelId = await requireActiveHotelId(providedHotelId);
  const resolvedOwner = await resolveHotelOwnerUid(hotelId);
  const cached = !forceRefresh ? expensesCache.get(hotelId, resolvedOwner) : null;
  if (cached) return cached.items;
  const path = `hotels/${hotelId}/expenses`;
  try {
    const page = await fetchOrderedPage<ExpenseDoc>(
      hotelColRef(hotelId, 'expenses'),
      'expenses_expenseDate',
      {
        ownerUid: resolvedOwner,
        orderField: 'expenseDate',
        orderDirection: 'desc',
        pageSize,
        sortFallback: (a, b) => String(b.expenseDate || '').localeCompare(String(a.expenseDate || '')),
      }
    );
    expensesCache.set(hotelId, resolvedOwner, page.items, page.lastDoc, page.hasMore);
    return page.items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function readHrEntriesDocs(
  providedHotelId?: string,
  forceRefresh = false,
  pageSize = DEFAULT_FINANCIAL_PAGE_SIZE
): Promise<HrEntryDoc[]> {
  const hotelId = await requireActiveHotelId(providedHotelId);
  const resolvedOwner = await resolveHotelOwnerUid(hotelId);
  const cached = !forceRefresh ? hrEntriesCache.get(hotelId, resolvedOwner) : null;
  if (cached) return cached.items;
  const path = `hotels/${hotelId}/hr_entries`;
  try {
    const page = await fetchOrderedPage<HrEntryDoc>(
      hotelColRef(hotelId, 'hr_entries'),
      'hr_entries_entryDate',
      {
        ownerUid: resolvedOwner,
        orderField: 'entryDate',
        orderDirection: 'desc',
        pageSize,
        sortFallback: (a, b) => String(b.entryDate || '').localeCompare(String(a.entryDate || '')),
      }
    );
    hrEntriesCache.set(hotelId, resolvedOwner, page.items, page.lastDoc, page.hasMore);
    return page.items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function readVouchersDocs(
  providedHotelId?: string,
  forceRefresh = false,
  pageSize = DEFAULT_FINANCIAL_PAGE_SIZE
): Promise<VoucherDoc[]> {
  const hotelId = await requireActiveHotelId(providedHotelId);
  const resolvedOwner = await resolveHotelOwnerUid(hotelId);
  const cached = !forceRefresh ? vouchersCache.get(hotelId, resolvedOwner) : null;
  if (cached) return cached.items;
  const path = `hotels/${hotelId}/vouchers`;
  try {
    const page = await fetchOrderedPage<VoucherDoc>(
      hotelColRef(hotelId, 'vouchers'),
      'vouchers_voucherDate',
      {
        ownerUid: resolvedOwner,
        orderField: 'voucherDate',
        orderDirection: 'desc',
        pageSize,
        sortFallback: (a, b) => {
          const dateDiff = String(b.voucherDate || '').localeCompare(String(a.voucherDate || ''));
          if (dateDiff !== 0) return dateDiff;
          return String(b.voucherNumber || '').localeCompare(String(a.voucherNumber || ''));
        },
      }
    );
    vouchersCache.set(hotelId, resolvedOwner, page.items, page.lastDoc, page.hasMore);
    return page.items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

function mergeExpenseCategories(existing: unknown, additions: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (val: unknown) => {
    const c = cleanText(val, 100);
    if (c && !seen.has(c)) {
      seen.add(c);
      out.push(c);
    }
  };
  if (Array.isArray(existing)) {
    for (const item of existing) push(item);
  }
  for (const item of additions) push(item);
  return out.slice(0, 50);
}

function generateVoucherNumber(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const ymd = `${String(d.getFullYear()).slice(-2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `V-${ymd}-${rand}`;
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
        message: 'انتهت صلاحية تفعيل النظام أو تم إيقافه. يرجى التواصل مع واتساب النظام (009647701608277) لتجديد الترخيص.',
      };
    }
    if (priv.licenseExpiryDate) {
      const exp = new Date(`${priv.licenseExpiryDate}T23:59:59.999`);
      if (!Number.isNaN(exp.getTime()) && Date.now() > exp.getTime()) {
        return {
          expired: true,
          active: false,
          message: 'انتهت صلاحية تفعيل النظام. يرجى التواصل مع واتساب النظام (009647701608277) لتجديد الترخيص.',
        };
      }
    }
    return { expired: false, active: true };
  }

  if (pub.isExpired || !pub.isActivated) {
    return {
      expired: true,
      active: false,
      message:
        pub.expiryMessage ||
        'انتهت صلاحية تفعيل النظام. يرجى التواصل مع واتساب النظام (009647701608277) لتجديد الترخيص.',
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
    ? lic.message ||
      'انتهت صلاحية تفعيل النظام. يرجى التواصل مع واتساب النظام (009647701608277) لتجديد الترخيص.'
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
    !resolvedLogo || resolvedLogo === '/pwa-192x192.png'
      ? PROGRAM_ICON_URL
      : resolvedLogo;

  const hasCustomLogo = Boolean(
    effectiveLogo &&
      effectiveLogo !== PROGRAM_ICON_URL &&
      effectiveLogo !== '/pwa-192x192.png'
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
    hideLoginButton: Boolean(pub.hideLoginButton),
    hideServicesButton: Boolean(pub.hideServicesButton),
    carouselImages: resolvedCarousel,
  };
}

let offlineStateRefreshHandler: ((state: AppStateResponse) => void) | null = null;

export function setOfflineSyncStateRefreshHandler(cb: ((state: AppStateResponse) => void) | null): void {
  offlineStateRefreshHandler = cb;
}

async function composeAppStateFromDocs(params: {
  sess: HotelSession;
  hotelId: string;
  pub: HotelPublicDoc;
  priv: HotelPrivateDoc;
  empDocs: EmployeeDoc[];
  roomDocs: RoomDoc[];
  archiveDocs: ArchiveDoc[];
  expenseDocs: ExpenseDoc[];
  hrDocs: HrEntryDoc[];
  voucherDocs: VoucherDoc[];
  fromCache?: boolean;
  syncLicenseIfNeeded?: boolean;
}): Promise<AppStateResponse> {
  const {
    sess,
    hotelId,
    priv,
    empDocs,
    roomDocs,
    archiveDocs,
    expenseDocs,
    hrDocs,
    voucherDocs,
    fromCache = false,
    syncLicenseIfNeeded = true,
  } = params;
  const pub = params.pub;

  cachedHotelId = hotelId;
  cachedOwnerUid = pub.ownerUid;
  cachedLicenseActive = priv.licenseActive ?? !pub.isExpired;
  cachedLicenseExpiryDate = priv.licenseExpiryDate || '';

  const lic = checkLicenseEffective(pub, priv);
  const syncedPub = syncLicenseIfNeeded
    ? await syncHotelPublicLicenseIfOwner(
        hotelId,
        auth.currentUser?.emailVerified ? auth.currentUser.uid : undefined,
        pub,
        lic
      )
    : pub;
  const brand = await buildResolvedBrand(syncedPub, hotelId);

  if (lic.expired) {
    return {
      isSetup: true,
      hotelId,
      isExpired: true,
      isActivated: false,
      licenseActive: priv.licenseActive ?? false,
      licenseExpiryDate: priv.licenseExpiryDate || '',
      message: lic.message,
      ...brand,
      carouselTexts: [],
      carouselImages: [],
      employees: [],
      rooms: [],
      appWebUrl: buildHotelWebUrl(hotelId),
    };
  }

  const isAdmin = sess.role === 'ADMIN';
  const resolvedRooms: RoomData[] = (
    await Promise.all(
      roomDocs.map(async (r) => {
        const imgs = await resolveMediaList(r.images || [], hotelId);
        return mapRoomDocToRoomData(r, imgs);
      })
    )
  ).sort((a, b) => compareRoomNumbers(a.number, b.number) || a.rowIndex - b.rowIndex);

  const expenses: ExpenseRecord[] = expenseDocs.map((x) => ({
    id: x.id,
    category: x.category,
    amount: Number(x.amount || 0),
    expenseDate: x.expenseDate,
    note: x.note || '',
    recordedBy: x.recordedBy || '',
    voucherId: x.voucherId || '',
  }));

  const hrEntries: HrEntry[] = hrDocs.map((h) => ({
    id: h.id,
    employeeName: h.employeeName,
    kind: h.kind,
    amount: Number(h.amount || 0),
    leaveDays: Number(h.leaveDays || 0),
    fromDate: h.fromDate || '',
    toDate: h.toDate || '',
    entryDate: h.entryDate,
    note: h.note || '',
  }));

  const vouchers: VoucherRecord[] = voucherDocs.map((v) => ({
    id: v.id,
    voucherNumber: v.voucherNumber,
    partyName: v.partyName,
    category: v.category,
    amount: Number(v.amount || 0),
    voucherDate: v.voucherDate,
    note: v.note || '',
    recordedBy: v.recordedBy || '',
    linkedExpenseId: v.linkedExpenseId || '',
  }));

  const expenseCategories = mergeExpenseCategories(
    syncedPub.expenseCategories,
    isAdmin ? expenses.map((e) => e.category) : []
  );

  const stateResult: AppStateResponse = {
    isSetup: true,
    hotelId,
    isActivated: lic.active,
    licenseActive: priv.licenseActive ?? lic.active,
    licenseExpiryDate: priv.licenseExpiryDate || '',
    ...brand,
    carouselTexts: syncedPub.carouselTexts || [],
    employees: empDocs.map((e) => ({
      id: e.id,
      name: e.name,
      salary: Number(e.salary || 0),
      accessRole: normalizeEmployeeAccessRole(e.accessRole) || 'full',
    })),
    rooms: resolvedRooms,
    knownGuests: collectKnownGuests(roomDocs, archiveDocs),
    expenseCategories,
    appWebUrl: buildHotelWebUrl(hotelId),
    ...(isAdmin
      ? {
          playConfig: normalizePlayConfigBrand(priv.playConfig),
          taxPercent: Math.max(0, Math.min(100, Number(priv.taxPercent || 0))),
          expenses,
          hrEntries,
          vouchers,
        }
      : {}),
  };

  if (!isBrowserOffline() && !fromCache) {
    void cacheHotelAppState(hotelId, stateResult);
    const nextAuthPayload = {
      adminPasswordHash: priv.adminPasswordHash || '',
      employees: empDocs.map((e) => ({
        id: e.id,
        name: e.name,
        passwordHash: e.passwordHash,
        salary: Number(e.salary || 0),
        accessRole: normalizeEmployeeAccessRole(e.accessRole) || 'full',
      })),
      licenseActive: priv.licenseActive ?? lic.active,
      licenseExpiryDate: priv.licenseExpiryDate || '',
      ownerUid: priv.ownerUid || syncedPub.ownerUid || '',
    };
    const nextAuthFp = `${hotelId}::${JSON.stringify(nextAuthPayload)}`;
    if (nextAuthFp !== lastAuthCacheFingerprint) {
      lastAuthCacheFingerprint = nextAuthFp;
      void saveOfflineAuthCache(hotelId, {
        ...nextAuthPayload,
        updatedAt: Date.now(),
      });
    }
    void markServerReachable();
  }

  // Always preserve any queued unsent local offline operations on top of the fresh snapshot
  const pendingOps = await listOperations(hotelId).catch(() => []);
  const hasUnsentOps = pendingOps.some((o) => o.status === 'pending' || o.status === 'syncing');
  if (!hasUnsentOps) {
    return stateResult;
  }
  return applyPendingOpsToAppState(stateResult, pendingOps);
}

async function buildFullAppState(
  sess: HotelSession,
  opts?: { includeAdminCollections?: boolean }
): Promise<AppStateResponse> {
  const hotelId = sess.hotelId;
  void setOfflineSyncHotel(hotelId);
  let pub: HotelPublicDoc | null = null;
  const sanitizeStateForRole = (state: AppStateResponse): AppStateResponse => {
    if (sess.role === 'ADMIN') return state;
    const { playConfig: _p, taxPercent: _t, expenses: _e, hrEntries: _h, vouchers: _v, ...empState } = state;
    return empState;
  };

  if (isBrowserOffline()) {
    const projected = await loadProjectedAppState(hotelId);
    if (projected) return sanitizeStateForRole(projected);
  }

  let priv: HotelPrivateDoc | null = null;
  try {
    [pub, priv] = await Promise.all([
      readHotelPublicDoc(hotelId),
      readHotelPrivateDoc(hotelId),
    ]);
  } catch (err) {
    if (shouldFallbackOffline(err)) {
      await markServerUnreachable();
      const projected = await loadProjectedAppState(hotelId);
      if (projected) return sanitizeStateForRole(projected);
    }
    throw err;
  }

  if (!pub || !pub.isSetup) {
    if (isBrowserOffline()) {
      const projected = await loadProjectedAppState(hotelId);
      if (projected) return sanitizeStateForRole(projected);
    }
    throw new Error('النظام غير مهيّأ بعد.');
  }

  cachedHotelId = hotelId;
  cachedOwnerUid = pub.ownerUid;
  cachedLicenseActive = priv?.licenseActive ?? !pub.isExpired;
  cachedLicenseExpiryDate = priv?.licenseExpiryDate || '';

  // Enforce central revocation using the already-loaded private config (zero extra reads)
  if (!isBrowserOffline() && priv) {
    const revoked = await enforceRemoteBrowserTrust(hotelId, priv, { notifySessionExpired: true });
    if (revoked) {
      throw new Error('SESSION_EXPIRED');
    }
  }

  // Check license validity before querying subcollections to avoid wasted reads on expired hotels
  const lic = checkLicenseEffective(pub, priv);
  if (lic.expired) {
    return composeAppStateFromDocs({
      sess,
      hotelId,
      pub,
      priv,
      empDocs: [],
      roomDocs: [],
      archiveDocs: [],
      expenseDocs: [],
      hrDocs: [],
      voucherDocs: [],
    });
  }

  const isAdmin = sess.role === 'ADMIN';
  const loadAdminCols =
    isAdmin &&
    opts?.includeAdminCollections !== false &&
    Boolean(auth.currentUser?.emailVerified && auth.currentUser.uid === pub.ownerUid);
  let empDocs: EmployeeDoc[];
  let roomDocs: RoomDoc[];
  let archiveDocs: ArchiveDoc[];
  let expenseDocs: ExpenseDoc[];
  let hrDocs: HrEntryDoc[];
  let voucherDocs: VoucherDoc[];
  try {
    [empDocs, roomDocs, archiveDocs, expenseDocs, hrDocs, voucherDocs] = await Promise.all([
      readEmployeesDocs(hotelId),
      readRoomsDocs(hotelId),
      readArchiveDocs(hotelId),
      loadAdminCols ? readExpensesDocs(hotelId) : Promise.resolve([] as ExpenseDoc[]),
      loadAdminCols ? readHrEntriesDocs(hotelId) : Promise.resolve([] as HrEntryDoc[]),
      loadAdminCols ? readVouchersDocs(hotelId) : Promise.resolve([] as VoucherDoc[]),
    ]);
  } catch (err) {
    if (shouldFallbackOffline(err)) {
      await markServerUnreachable();
      const projected = await loadProjectedAppState(hotelId);
      if (projected) return sanitizeStateForRole(projected);
    }
    throw err;
  }

  return composeAppStateFromDocs({
    sess,
    hotelId,
    pub,
    priv,
    empDocs,
    roomDocs,
    archiveDocs,
    expenseDocs,
    hrDocs,
    voucherDocs,
  });
}

function isNonRetryableListenerError(err: unknown): boolean {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  return code === 'permission-denied' || code === 'unauthenticated';
}

function mapAuditLogDocs(auditDocs: AuditLogDoc[]): AuditLogRecord[] {
  return auditDocs.map((l) => ({
    id: l.id,
    action: l.action,
    category: l.category,
    actorName: l.actorName,
    actorRole: l.actorRole,
    actorUid: l.actorUid,
    target: l.target,
    details: l.details,
    timestampDisplay: l.timestampDisplay,
    source: 'audit_log',
  }));
}

function toPublicRoomPayload(room: RoomDoc) {
  return {
    id: room.id,
    rowIndex: room.rowIndex,
    number: room.number,
    type: room.type,
    beds: room.beds,
    floor: String(room.floor || '').trim().slice(0, 20),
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
    floor: String(room.floor || '').trim().slice(0, 20),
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

function mapRoomDocToRoomData(r: RoomDoc, images: string[]): RoomData {
  return {
    id: r.id,
    rowIndex: r.rowIndex,
    number: r.number,
    type: r.type,
    beds: r.beds,
    floor: String(r.floor || '').trim().slice(0, 20),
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
    images,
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
}

function buildStaffRoomUpdateFields(room: RoomDoc) {
  const {
    id: _id,
    rowIndex: _ri,
    number: _num,
    type: _tp,
    beds: _bd,
    floor: _fl,
    images: _im,
    ownerUid: _ow,
    ...staffFields
  } = buildWritableRoomFields(room);
  return staffFields;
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
    appName: cleanText(config.appName, 60).replace(/rTm/g, 'RTM') || pub?.hotelName || 'RTM لإدارة الفنادق',
    shortName: cleanText(config.shortName, 12).replace(/rTm/g, 'RTM') || 'RTM',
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

    let pub: HotelPublicDoc | null = null;
    try {
      pub = await readHotelPublicDoc(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        void markServerUnreachable();
        const cachedPub = await loadCachedPublicState(hotelId);
        if (cachedPub) return cachedPub;
      }
      throw err;
    }

    if (!pub || !pub.isSetup) {
      if (isBrowserOffline()) {
        const cachedPub = await loadCachedPublicState(hotelId);
        if (cachedPub) return cachedPub;
      }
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
    if (priv && user && user.emailVerified && !isBrowserOffline()) {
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
        .sort(
          (a, b) =>
            compareRoomNumbers(a.number, b.number) ||
            Number(a.rowIndex || 0) - Number(b.rowIndex || 0)
        );

      publicRooms = await Promise.all(
        docs.map(async (r) => ({
          id: r.id,
          number: r.number,
          type: r.type,
          beds: r.beds,
          floor: String(r.floor || '').trim().slice(0, 20),
          status: 'متاحة' as const,
          hasBooking: Boolean(r.hasBooking),
          images: await resolveMediaList(r.images || [], hotelId),
        }))
      );
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        void markServerUnreachable();
        const cachedPub = await loadCachedPublicState(hotelId);
        if (cachedPub) return cachedPub;
      }
      handleFirestoreError(err, OperationType.LIST, roomsPath);
    }

    const publicStateResult: PublicStateResponse = {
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
    void setOfflineSyncHotel(hotelId);
    if (!isBrowserOffline()) {
      void cacheHotelPublicState(hotelId, publicStateResult);
      void markServerReachable();
    } else {
      const cachedPub = await loadCachedPublicState(hotelId);
      if (cachedPub) return cachedPub;
    }
    return publicStateResult;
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

    const adminHash = await hashPin(adminPass);
    const devPasswordHash = '';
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
      expenseCategories: [] as string[],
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
        shortName: 'RTM',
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
    const createdSession: HotelSession = {
      token,
      hotelId,
      role: 'ADMIN',
      name: 'Admin',
      expiresAt: Date.now() + SESSION_TTL_MS,
    };
    setActiveSession(createdSession);

    const data = await buildFullAppState(createdSession);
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
    pass: string,
    rememberBrowser = false
  ): Promise<{
    success: boolean;
    expired?: boolean;
    message?: string;
    token?: string;
    role?: UserRole;
    name?: string;
  }> {
    const trimmed = String(name || '').trim();
    const isAdminLogin = trimmed === 'ADMIN' || trimmed === '__ADMIN__';
    const targetRole: UserRole = isAdminLogin ? 'ADMIN' : 'EMP';
    const targetName = isAdminLogin ? 'Admin' : trimmed;

    const attemptOfflineTrustedLogin = async (): Promise<{
      success: boolean;
      expired?: boolean;
      message?: string;
      token?: string;
      role?: UserRole;
      name?: string;
    }> => {
      const deviceId = await getOrCreateDeviceId();
      const trust = loadTrustedBrowserRecord();
      const urlHotelId = readHotelIdFromUrl();
      const resolvedHotelId = urlHotelId || cachedHotelId || trust?.hotelId || '';

      if (!trust || !resolvedHotelId || !isTrustedBrowserRecordValid(trust, { deviceId, hotelId: resolvedHotelId })) {
        throw new Error('تسجيل الدخول لأول مرة من هذا المتصفح يتطلب الاتصال بالإنترنت.');
      }

      if (auth.currentUser && auth.currentUser.uid !== trust.uid) {
        throw new Error('المتصفح المحفوظ مرتبط بحساب آخر. يرجى الاتصال بالإنترنت لتسجيل الدخول.');
      }

      if (!hasTrustedAccountForRole(trust, targetRole, targetName)) {
        throw new Error('هذا الحساب غير محفوظ للدخول دون إنترنت على هذا المتصفح. يرجى الاتصال بالإنترنت أولاً.');
      }

      const [cache, cachedApp, cachedPub] = await Promise.all([
        loadOfflineAuthCache(resolvedHotelId),
        loadProjectedAppState(resolvedHotelId),
        loadCachedPublicState(resolvedHotelId),
      ]);

      if (!cache) {
        throw new Error('لا توجد بيانات تحقق محفوظة محلياً. يرجى الاتصال بالإنترنت لتسجيل الدخول.');
      }

      const licCheck = checkCachedLicenseStatus({ cache, appState: cachedApp, pub: cachedPub });
      if (licCheck.expired) {
        return { success: false, expired: true, message: licCheck.message };
      }

      if (!String(pass || '').trim()) {
        throw new Error('الحساب أو الرمز السري غير صحيح.');
      }

      if (isAdminLogin) {
        const ok = await verifyPin(cache.adminPasswordHash, pass);
        if (!ok) throw new Error('الحساب أو الرمز السري غير صحيح.');
      } else {
        const emp = cache.employees.find((e) => e.name === targetName);
        if (!emp) throw new Error('الحساب أو الرمز السري غير صحيح.');
        const ok = await verifyPin(emp.passwordHash, pass);
        if (!ok) throw new Error('الحساب أو الرمز السري غير صحيح.');
      }

      const now = Date.now();
      const updatedTrust = buildUpdatedTrustedBrowserRecord(trust, {
        deviceId,
        hotelId: resolvedHotelId,
        uid: trust.uid,
        email: trust.email,
        role: targetRole,
        name: targetName,
        epoch: trust.epoch,
        now,
      });
      saveTrustedBrowserRecord(updatedTrust);

      cachedHotelId = resolvedHotelId;
      cachedOwnerUid = cache.ownerUid || cachedOwnerUid;
      cachedLicenseActive = true;
      cachedLicenseExpiryDate = cache.licenseExpiryDate || cachedApp?.licenseExpiryDate || '';
      offlineVerifiedSession = { uid: trust.uid, hotelId: resolvedHotelId, deviceId };
      void setOfflineSyncHotel(resolvedHotelId);

      const token = generateSafeId('sess');
      setActiveSession({
        token,
        hotelId: resolvedHotelId,
        role: targetRole,
        name: targetName,
        expiresAt: now + SESSION_TTL_MS,
        rememberBrowser: true,
      });
      return { success: true, token, role: targetRole, name: targetName };
    };

    if (isBrowserOffline()) {
      return attemptOfflineTrustedLogin();
    }

    const authReady = await waitForAuthReady();
    if (!authReady) {
      const trustStatus = await getTrustedBrowserStatus();
      if (trustStatus.trusted && isBrowserOffline()) {
        return attemptOfflineTrustedLogin();
      }
      throw new Error('يرجى تسجيل الدخول بحساب Google المعتمد للمنشأة أولاً.');
    }

    let hotelId = '';
    try {
      hotelId = await requireActiveHotelId();
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return attemptOfflineTrustedLogin();
      }
      throw err;
    }

    const reachable = await probeServerReachability(hotelId, 5000);
    if (!reachable) {
      return attemptOfflineTrustedLogin();
    }

    let authorized = false;
    try {
      authorized = await isCurrentUserAuthorizedStaff(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return attemptOfflineTrustedLogin();
      }
      throw err;
    }
    if (!authorized) {
      throw new Error('حساب Google الحالي غير مصرح له بإدارة هذا الفندق.');
    }

    let pub: HotelPublicDoc | null = null;
    let priv: HotelPrivateDoc;
    try {
      const [pubDoc, privSnap] = await Promise.all([
        readHotelPublicDoc(hotelId),
        getDocFromServer(hotelPrivateRef(hotelId)).catch((err) => {
          if (shouldFallbackOffline(err)) throw err;
          return getDoc(hotelPrivateRef(hotelId));
        }),
      ]);
      pub = pubDoc;
      if (!privSnap.exists()) {
        throw new Error('لم يتم العثور على إعدادات الأمان الخاصة بالفندق.');
      }
      priv = privSnap.data() as HotelPrivateDoc;
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return attemptOfflineTrustedLogin();
      }
      throw err;
    }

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

    let emps: EmployeeDoc[] = [];
    try {
      emps = await readEmployeesDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return attemptOfflineTrustedLogin();
      }
      throw err;
    }

    if (isAdminLogin) {
      const ok = await verifyPin(priv.adminPasswordHash, pass);
      if (!ok) throw new Error('الحساب أو الرمز السري غير صحيح.');
    } else {
      const emp = emps.find((e) => e.name === targetName);
      if (!emp) throw new Error('الحساب أو الرمز السري غير صحيح.');
      const ok = await verifyPin(emp.passwordHash, pass);
      if (!ok) throw new Error('الحساب أو الرمز السري غير صحيح.');
    }

    // Always refresh local PBKDF2 offline auth cache on successful online login
    const nextAuthPayload = {
      adminPasswordHash: priv.adminPasswordHash || '',
      employees: emps.map((e) => ({
        id: e.id,
        name: e.name,
        passwordHash: e.passwordHash,
        salary: Number(e.salary || 0),
        accessRole: normalizeEmployeeAccessRole(e.accessRole) || 'full',
      })),
      licenseActive: priv.licenseActive ?? lic.active,
      licenseExpiryDate: priv.licenseExpiryDate || '',
      ownerUid: priv.ownerUid || pub.ownerUid || '',
    };
    const nextAuthFp = `${hotelId}::${JSON.stringify(nextAuthPayload)}`;
    lastAuthCacheFingerprint = nextAuthFp;
    void saveOfflineAuthCache(hotelId, {
      ...nextAuthPayload,
      updatedAt: Date.now(),
    });

    // Enforce revocation against any previously saved local trust record before updating trust
    const deviceId = await getOrCreateDeviceId();
    const existingLocalTrust = loadTrustedBrowserRecord();
    const wasLocallyRevoked = Boolean(
      existingLocalTrust &&
        existingLocalTrust.hotelId === hotelId &&
        isRevokedByCentralRecord(existingLocalTrust, priv)
    );
    const remoteRevokedIds = Array.isArray(priv.revokedBrowserIds) ? priv.revokedBrowserIds : [];
    const isDeviceCentrallyRevoked = remoteRevokedIds.includes(deviceId);
    const remoteMinEpoch = Math.max(0, Math.floor(Number(priv.minTrustEpoch || 0)));
    const parsedRemoteList = (Array.isArray(priv.trustedBrowsers) ? priv.trustedBrowsers : [])
      .map((s) => parseTrustedBrowserEntry(s))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    const existingRemoteEntry = parsedRemoteList.find((e) => e.deviceId === deviceId);

    if (wasLocallyRevoked) {
      clearTrustedBrowserRecord();
    }

    let keepRemembered = rememberBrowser === true;
    const now = Date.now();
    if (rememberBrowser === true) {
      const baseEpoch = Math.max(
        remoteMinEpoch,
        existingRemoteEntry?.epoch || 0,
        wasLocallyRevoked ? (existingLocalTrust?.epoch || 0) : 0,
        0
      );
      const nextEpoch =
        wasLocallyRevoked || isDeviceCentrallyRevoked
          ? baseEpoch + 1
          : Math.max(1, baseEpoch || 1);

      const updatedLocal = buildUpdatedTrustedBrowserRecord(
        wasLocallyRevoked || isDeviceCentrallyRevoked ? null : existingLocalTrust,
        {
          deviceId,
          hotelId,
          uid: authReady.uid,
          email: authReady.email || '',
          role: targetRole,
          name: targetName,
          epoch: nextEpoch,
          now,
        }
      );
      saveTrustedBrowserRecord(updatedLocal);

      // Persist centrally if current user is the hotel owner
      if (authReady.emailVerified && authReady.uid === pub.ownerUid) {
        const nextEntryRaw = serializeTrustedBrowserEntry({
          deviceId,
          epoch: nextEpoch,
          savedAt: updatedLocal.savedAt,
          lastVerifiedAt: now,
          label: detectBrowserLabel(),
          accounts: updatedLocal.accounts.map((a) => ({ role: a.role, name: a.name })),
        });
        const nextTrustedList = [
          nextEntryRaw,
          ...parsedRemoteList
            .filter((e) => e.deviceId !== deviceId)
            .map((e) => serializeTrustedBrowserEntry(e)),
        ].slice(0, 20);
        const nextRevokedList = remoteRevokedIds.filter((id) => id !== deviceId).slice(0, 50);
        try {
          await updateDoc(hotelPrivateRef(hotelId), {
            trustedBrowsers: nextTrustedList,
            revokedBrowserIds: nextRevokedList,
            minTrustEpoch: remoteMinEpoch,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Do not fail login if central metadata update hits a transient error
        }
      }
    } else if (
      !wasLocallyRevoked &&
      !isDeviceCentrallyRevoked &&
      existingLocalTrust &&
      isTrustedBrowserRecordValid(existingLocalTrust, {
        deviceId,
        hotelId,
        uid: authReady.uid,
        role: targetRole,
        name: targetName,
      })
    ) {
      // Preserve previously saved browser trust on normal re-login without re-checking box
      keepRemembered = true;
      saveTrustedBrowserRecord(
        buildUpdatedTrustedBrowserRecord(existingLocalTrust, {
          deviceId,
          hotelId,
          uid: authReady.uid,
          email: authReady.email || existingLocalTrust.email,
          role: targetRole,
          name: targetName,
          epoch: existingLocalTrust.epoch,
          now,
        })
      );
    }

    offlineVerifiedSession = null;
    cachedHotelId = hotelId;
    cachedOwnerUid = pub.ownerUid;
    cachedLicenseActive = priv.licenseActive ?? lic.active;
    cachedLicenseExpiryDate = priv.licenseExpiryDate || '';
    void setOfflineSyncHotel(hotelId);

    const token = generateSafeId('sess');
    setActiveSession({
      token,
      hotelId,
      role: targetRole,
      name: targetName,
      expiresAt: now + SESSION_TTL_MS,
      rememberBrowser: keepRemembered,
    });
    return { success: true, token, role: targetRole, name: targetName };
  },

  async logout(): Promise<{ success: boolean }> {
    // Clear active UI session only; keep explicitly saved trusted-browser recognition
    // so reopening offline still recognizes the browser and requires the PIN again.
    activeSession = null;
    offlineVerifiedSession = null;
    clearPersistedSessionMeta();
    actorTickets.clear();
    return { success: true };
  },

  async signOutGoogleAccount(): Promise<void> {
    clearActiveSessionToken();
    clearTrustedBrowserRecord();
    clearSavedHotelId();
    await signOutGoogle();
  },

  async getTrustedBrowsers(): Promise<TrustedBrowsersResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const currentDeviceId = await getOrCreateDeviceId().catch(() => '');
    if (isBrowserOffline()) {
      throw new Error('إدارة المتصفحات المعتمدة تتطلب وجود اتصال بالإنترنت.');
    }
    const [pub, privSnap] = await Promise.all([
      readHotelPublicDoc(hotelId),
      getDocFromServer(hotelPrivateRef(hotelId)).catch(() => getDoc(hotelPrivateRef(hotelId))),
    ]);
    if (!privSnap.exists()) {
      return {
        currentDeviceId,
        minTrustEpoch: 0,
        revokedBrowserIds: [],
        browsers: [],
        canManage: false,
      };
    }
    const priv = privSnap.data() as HotelPrivateDoc;
    const canManage = Boolean(
      auth.currentUser?.emailVerified && pub?.ownerUid && auth.currentUser.uid === pub.ownerUid
    );
    const revokedBrowserIds = Array.isArray(priv.revokedBrowserIds) ? priv.revokedBrowserIds : [];
    const browsers: TrustedBrowserInfo[] = (Array.isArray(priv.trustedBrowsers) ? priv.trustedBrowsers : [])
      .map((raw) => parseTrustedBrowserEntry(raw))
      .filter((e): e is NonNullable<typeof e> => Boolean(e))
      .filter((e) => !revokedBrowserIds.includes(e.deviceId))
      .sort((a, b) => b.lastVerifiedAt - a.lastVerifiedAt)
      .map((e) => ({
        ...e,
        isCurrent: Boolean(currentDeviceId && e.deviceId === currentDeviceId),
      }));

    return {
      currentDeviceId,
      minTrustEpoch: Math.max(0, Math.floor(Number(priv.minTrustEpoch || 0))),
      revokedBrowserIds,
      browsers,
      canManage,
    };
  },

  async revokeTrustedBrowser(deviceId: string): Promise<TrustedBrowsersResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const targetId = String(deviceId || '').trim();
    if (!targetId) {
      throw new Error('معرّف المتصفح غير صالح.');
    }
    if (isBrowserOffline()) {
      throw new Error('إلغاء اعتماد المتصفح يتطلب وجود اتصال بالإنترنت.');
    }
    const [pub, privSnap] = await Promise.all([
      readHotelPublicDoc(hotelId),
      getDocFromServer(hotelPrivateRef(hotelId)),
    ]);
    if (!auth.currentUser?.emailVerified || !pub?.ownerUid || auth.currentUser.uid !== pub.ownerUid) {
      throw new Error('هذه العملية متاحة لحساب مالك الفندق فقط.');
    }
    if (!privSnap.exists()) {
      throw new Error('لم يتم العثور على إعدادات الأمان الخاصة بالفندق.');
    }
    const priv = privSnap.data() as HotelPrivateDoc;
    const existingTrusted = (Array.isArray(priv.trustedBrowsers) ? priv.trustedBrowsers : [])
      .map((raw) => parseTrustedBrowserEntry(raw))
      .filter((e): e is NonNullable<typeof e> => Boolean(e))
      .filter((e) => e.deviceId !== targetId)
      .map((e) => serializeTrustedBrowserEntry(e))
      .slice(0, 20);
    const existingRevoked = Array.isArray(priv.revokedBrowserIds) ? priv.revokedBrowserIds : [];
    const nextRevoked = [targetId, ...existingRevoked.filter((id) => id !== targetId)].slice(0, 50);

    await updateDoc(hotelPrivateRef(hotelId), {
      trustedBrowsers: existingTrusted,
      revokedBrowserIds: nextRevoked,
      updatedAt: serverTimestamp(),
    });

    const currentDeviceId = await getOrCreateDeviceId().catch(() => '');
    if (currentDeviceId && currentDeviceId === targetId) {
      clearTrustedBrowserRecord();
    }

    return firestoreApi.getTrustedBrowsers();
  },

  async revokeAllTrustedBrowsers(): Promise<TrustedBrowsersResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    if (isBrowserOffline()) {
      throw new Error('إلغاء اعتماد المتصفحات يتطلب وجود اتصال بالإنترنت.');
    }
    const [pub, privSnap] = await Promise.all([
      readHotelPublicDoc(hotelId),
      getDocFromServer(hotelPrivateRef(hotelId)),
    ]);
    if (!auth.currentUser?.emailVerified || !pub?.ownerUid || auth.currentUser.uid !== pub.ownerUid) {
      throw new Error('هذه العملية متاحة لحساب مالك الفندق فقط.');
    }
    if (!privSnap.exists()) {
      throw new Error('لم يتم العثور على إعدادات الأمان الخاصة بالفندق.');
    }
    const priv = privSnap.data() as HotelPrivateDoc;
    const parsedTrusted = (Array.isArray(priv.trustedBrowsers) ? priv.trustedBrowsers : [])
      .map((raw) => parseTrustedBrowserEntry(raw))
      .filter((e): e is NonNullable<typeof e> => Boolean(e));
    const maxEntryEpoch = parsedTrusted.reduce((m, e) => Math.max(m, e.epoch), 0);
    const currentMin = Math.max(0, Math.floor(Number(priv.minTrustEpoch || 0)));
    const nextMinEpoch = Math.max(currentMin, maxEntryEpoch) + 1;

    await updateDoc(hotelPrivateRef(hotelId), {
      trustedBrowsers: [],
      revokedBrowserIds: [],
      minTrustEpoch: nextMinEpoch,
      updatedAt: serverTimestamp(),
    });

    clearTrustedBrowserRecord();

    return firestoreApi.getTrustedBrowsers();
  },

  async verifyActor(
    name: string,
    pass: string
  ): Promise<{ success: boolean; actorName: string; ticket: string }> {
    const sess = requireHotelSession();
    const trimmed = String(name || '').trim();
    const verifyFromCache = async () => {
      const cache = await loadOfflineAuthCache(sess.hotelId);
      if (!cache) {
        throw new Error('لا توجد بيانات تحقق محفوظة محلياً. يرجى المحاولة عند توفر الاتصال.');
      }
      if (trimmed === 'ADMIN' || trimmed === '__ADMIN__') {
        const ok = await verifyPin(cache.adminPasswordHash, pass);
        if (!ok) throw new Error('تحقق من الحساب والرمز السري.');
        return { success: true, actorName: 'Admin', ticket: createActorTicket('Admin') };
      }
      const emp = cache.employees.find((e) => e.name === trimmed);
      if (!emp) throw new Error('تحقق من الحساب والرمز السري.');
      const ok = await verifyPin(emp.passwordHash, pass);
      if (!ok) throw new Error('تحقق من الحساب والرمز السري.');
      return { success: true, actorName: emp.name, ticket: createActorTicket(emp.name) };
    };

    if (isBrowserOffline()) {
      return verifyFromCache();
    }

    try {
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
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return verifyFromCache();
      }
      throw err;
    }
  },

  async getState(opts?: { includeAdminCollections?: boolean }): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    return buildFullAppState(sess, opts);
  },

  async updateAdminCredentials(
    currentPass: string,
    newPass: string
  ): Promise<{ success: boolean; token?: string; message?: string }> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const trimmedNew = String(newPass || '').trim();
    if (!trimmedNew || trimmedNew.length < 3) {
      throw new Error('يرجى إدخال رقم سري جديد لا يقل عن 3 رموز.');
    }

    const queueAdminPassUpdate = async (newHash: string) => {
      const cache = await loadOfflineAuthCache(hotelId);
      if (cache) {
        await saveOfflineAuthCache(hotelId, {
          ...cache,
          adminPasswordHash: newHash,
          updatedAt: Date.now(),
        });
      }
      await queueHotelMutation({
        hotelId,
        type: 'updateAdminCredentials',
        label: 'تحديث رمز المدير',
        target: 'Admin',
        actorName: sess.name,
        actorRole: sess.role,
        payload: { newPasswordHash: newHash },
      });
      const token = generateSafeId('sess');
      setActiveSession({
        token,
        hotelId,
        role: 'ADMIN',
        name: 'Admin',
        expiresAt: Date.now() + SESSION_TTL_MS,
        rememberBrowser: sess.rememberBrowser === true,
      });
      return {
        success: true,
        token,
        message: 'تم تحديث الرقم السري للأدمن بنجاح.',
      };
    };

    if (isBrowserOffline()) {
      const cache = await loadOfflineAuthCache(hotelId);
      if (!cache) throw new Error('تعذر التحقق من الرقم السري الحالي دون اتصال.');
      const ok = await verifyPin(cache.adminPasswordHash, currentPass);
      if (!ok) throw new Error('الرقم السري الحالي للأدمن غير صحيح.');
      const newHash = await hashPin(trimmedNew);
      return queueAdminPassUpdate(newHash);
    }

    let priv: HotelPrivateDoc;
    try {
      priv = await readHotelPrivateDoc(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cache = await loadOfflineAuthCache(hotelId);
        if (!cache) throw new Error('تعذر التحقق من الرقم السري الحالي دون اتصال.');
        const ok = await verifyPin(cache.adminPasswordHash, currentPass);
        if (!ok) throw new Error('الرقم السري الحالي للأدمن غير صحيح.');
        return queueAdminPassUpdate(await hashPin(trimmedNew));
      }
      throw err;
    }

    const ok = await verifyPin(priv.adminPasswordHash, currentPass);
    if (!ok) {
      throw new Error('الرقم السري الحالي للأدمن غير صحيح.');
    }

    const newHash = await hashPin(trimmedNew);
    try {
      await updateDoc(hotelPrivateRef(hotelId), {
        adminPasswordHash: newHash,
        updatedAt: serverTimestamp(),
      });
      const cache = await loadOfflineAuthCache(hotelId);
      if (cache) {
        void saveOfflineAuthCache(hotelId, {
          ...cache,
          adminPasswordHash: newHash,
          updatedAt: Date.now(),
        });
      }
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return queueAdminPassUpdate(newHash);
      }
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/config/private`);
    }

    const token = generateSafeId('sess');
    setActiveSession({
      token,
      hotelId,
      role: 'ADMIN',
      name: 'Admin',
      expiresAt: Date.now() + SESSION_TTL_MS,
      rememberBrowser: sess.rememberBrowser === true,
    });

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
    hideLoginButton?: boolean;
    hideServicesButton?: boolean;
  }): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    if ('hotelEmail' in payload && String(payload.hotelEmail || '').trim() && !cleanEmail(payload.hotelEmail)) {
      throw new Error('صيغة البريد الإلكتروني غير صالحة.');
    }
    if ('hotelMapUrl' in payload && String(payload.hotelMapUrl || '').trim() && !normalizeMapUrl(payload.hotelMapUrl || '')) {
      throw new Error('أدخل رابط خرائط جوجل (http/https) أو إحداثيات صحيحة.');
    }

    const queueSettingsUpdate = async () => {
      const qPayload: Record<string, unknown> = {};
      const hotelNameClean = cleanText(payload.hotelName, 100);
      if (hotelNameClean) qPayload.hotelName = hotelNameClean;
      if ('hotelPhone' in payload) qPayload.hotelPhone = cleanPhone(payload.hotelPhone);
      if ('hotelAddress' in payload) qPayload.hotelAddress = cleanText(payload.hotelAddress, 250);
      if ('hotelPhone1' in payload) qPayload.hotelPhone1 = cleanPhone(payload.hotelPhone1);
      if ('hotelPhone2' in payload) qPayload.hotelPhone2 = cleanPhone(payload.hotelPhone2);
      if ('hotelPhone3' in payload) qPayload.hotelPhone3 = cleanPhone(payload.hotelPhone3);
      if ('hotelEmail' in payload) qPayload.hotelEmail = cleanEmail(payload.hotelEmail);
      if ('hideLoginButton' in payload && typeof payload.hideLoginButton === 'boolean') {
        qPayload.hideLoginButton = payload.hideLoginButton;
      }
      if ('hideServicesButton' in payload && typeof payload.hideServicesButton === 'boolean') {
        qPayload.hideServicesButton = payload.hideServicesButton;
      }
      if (payload.clearLocation === true) {
        qPayload.clearLocation = true;
      } else {
        if ('hotelMapUrl' in payload) qPayload.hotelMapUrl = normalizeMapUrl(payload.hotelMapUrl || '').slice(0, 800);
        if ('hotelLocationQr' in payload) {
          const qr = String(payload.hotelLocationQr || '').trim();
          qPayload.hotelLocationQr = qr.length <= 30000 ? qr : '';
        }
      }
      if (payload.removeLogo === true) {
        qPayload.removeLogo = true;
        qPayload.previewLogo = PROGRAM_ICON_URL;
      } else if ('hotelLogo' in payload && payload.hotelLogo !== undefined) {
        const logoVal = String(payload.hotelLogo || '').trim();
        if (logoVal.startsWith('data:image/')) {
          qPayload.hotelLogo = await savePendingOfflineImage(hotelId, 'public', logoVal);
          qPayload.previewLogo = logoVal;
        } else {
          const cleanLogo = cleanExternalOrRefUrl(logoVal);
          if (cleanLogo) {
            qPayload.hotelLogo = cleanLogo;
            qPayload.previewLogo = logoVal;
          }
        }
      }
      if (payload.removeBarcode === true) {
        qPayload.removeBarcode = true;
        qPayload.previewBarcode = '';
      } else if ('hotelBarcode' in payload && payload.hotelBarcode !== undefined) {
        const bcVal = String(payload.hotelBarcode || '').trim();
        if (!bcVal) {
          qPayload.hotelBarcode = '';
          qPayload.previewBarcode = '';
        } else if (bcVal.startsWith('data:image/')) {
          qPayload.hotelBarcode = await savePendingOfflineImage(hotelId, 'public', bcVal);
          qPayload.previewBarcode = bcVal;
        } else {
          qPayload.hotelBarcode = cleanExternalOrRefUrl(bcVal);
          qPayload.previewBarcode = bcVal;
        }
      }
      if (Array.isArray(payload.carouselTexts)) {
        qPayload.carouselTexts = payload.carouselTexts
          .map((t) => cleanText(t, 200))
          .filter(Boolean)
          .slice(0, 10);
      }
      if (Array.isArray(payload.carouselImages)) {
        const refs: string[] = [];
        const previews: string[] = [];
        for (const item of payload.carouselImages.slice(0, 10)) {
          const val = String(item || '').trim();
          if (!val) continue;
          if (val.startsWith('data:image/')) {
            refs.push(await savePendingOfflineImage(hotelId, 'public', val));
            previews.push(val);
          } else {
            const clean = cleanExternalOrRefUrl(val);
            if (clean) {
              refs.push(clean);
              previews.push(val);
            }
          }
        }
        qPayload.carouselImages = refs;
        qPayload.previewCarouselImages = previews;
      }
      return queueHotelMutation({
        hotelId,
        type: 'updateHotelSettings',
        label: 'تحديث إعدادات الفندق',
        target: hotelNameClean || 'إعدادات الفندق',
        actorName: sess.name,
        actorRole: sess.role,
        payload: qPayload,
      });
    };

    if (isBrowserOffline()) {
      return queueSettingsUpdate();
    }

    let pub: HotelPublicDoc | null = null;
    try {
      pub = await readHotelPublicDoc(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueSettingsUpdate();
      throw err;
    }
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
    if ('hideLoginButton' in payload && typeof payload.hideLoginButton === 'boolean') {
      updates.hideLoginButton = payload.hideLoginButton;
    }
    if ('hideServicesButton' in payload && typeof payload.hideServicesButton === 'boolean') {
      updates.hideServicesButton = payload.hideServicesButton;
    }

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
      updates.carouselImages = await persistMediaRefList(
        payload.carouselImages,
        hotelId,
        pub.ownerUid,
        10
      );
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
      if (shouldFallbackOffline(err)) return queueSettingsUpdate();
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

    const empId = generateSafeId('emp');
    const passwordHash = await hashPin(pass);

    const queueAddEmp = async () => {
      const cache = await loadOfflineAuthCache(hotelId);
      if (cache && !cache.employees.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
        await saveOfflineAuthCache(hotelId, {
          ...cache,
          employees: [...cache.employees, { id: empId, name, passwordHash, salary: 0 }],
          updatedAt: Date.now(),
        });
      }
      return queueHotelMutation({
        hotelId,
        type: 'addEmployee',
        label: 'إضافة موظف',
        target: name,
        actorName: sess.name,
        actorRole: sess.role,
        idempotencyKey: empId,
        payload: { empId, name, passwordHash, salary: 0 },
      });
    };

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      if (cached?.employees.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
        throw new Error('اسم الموظف مسجل مسبقاً.');
      }
      return queueAddEmp();
    }

    let pub: HotelPublicDoc | null = null;
    let emps: EmployeeDoc[] = [];
    try {
      [pub, emps] = await Promise.all([readHotelPublicDoc(hotelId), readEmployeesDocs(hotelId)]);
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueAddEmp();
      throw err;
    }
    if (!pub) throw new Error('إعدادات الفندق غير موجودة.');
    if (emps.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('اسم الموظف مسجل مسبقاً.');
    }

    const nextNames = [...emps.map((e) => e.name), name].slice(0, 50);

    try {
      const batch = writeBatch(db);
      batch.set(hotelSubDocRef(hotelId, 'employees', empId), {
        id: empId,
        name,
        passwordHash,
        salary: 0,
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
      if (shouldFallbackOffline(err)) return queueAddEmp();
      handleFirestoreError(err, OperationType.WRITE, `hotels/${hotelId}/employees/${empId}`);
    }

    return buildFullAppState(sess);
  },

  async updateEmployeeSalary(nameOrId: string, salaryRaw: number | string): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const key = cleanText(nameOrId, 128);
    const salary = Math.max(0, Math.min(1000000000, Math.round(cleanNum(salaryRaw))));

    const queueSal = async (empId?: string, empName?: string) =>
      queueHotelMutation({
        hotelId,
        type: 'updateEmployeeSalary',
        label: 'تحديث راتب موظف',
        target: empName || key,
        actorName: sess.name,
        actorRole: sess.role,
        payload: { empId: empId || '', employeeName: empName || key, salary },
      });

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const tgt = cached?.employees.find((e) => e.id === key || e.name === key);
      return queueSal(tgt?.id, tgt?.name || key);
    }

    let emps: EmployeeDoc[];
    try {
      emps = await readEmployeesDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        const tgt = cached?.employees.find((e) => e.id === key || e.name === key);
        return queueSal(tgt?.id, tgt?.name || key);
      }
      throw err;
    }
    const target = emps.find((e) => e.id === key || e.name === key);
    if (!target) throw new Error('تعذر العثور على سجل الموظف المطلوب تعديله.');

    try {
      await updateDoc(hotelSubDocRef(hotelId, 'employees', target.id), {
        salary,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueSal(target.id, target.name);
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/employees/${target.id}`);
    }

    return buildFullAppState(sess);
  },

  async addExpense(payload: {
    category: string;
    amount: number | string;
    expenseDate?: string;
    note?: string;
  }): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const category = cleanText(payload.category, 100);
    if (!category) throw new Error('أدخل فئة المصروف.');
    const amount = Math.round(cleanNum(payload.amount));
    if (amount <= 0 || amount > 1000000000) {
      throw new Error('أدخل مبلغ مصروف صحيح أكبر من صفر.');
    }
    const expenseDate = cleanDate(payload.expenseDate) || getIsoDateDaysFromNow(0);
    const note = cleanText(payload.note, 400);

    const expenseId = generateSafeId('exp');
    if (isBrowserOffline()) {
      return queueHotelMutation({
        hotelId,
        type: 'addExpense',
        label: 'إضافة مصروف',
        target: category,
        actorName: sess.name,
        actorRole: sess.role,
        idempotencyKey: expenseId,
        payload: { expenseId, category, amount, expenseDate, note },
      });
    }

    let pub: HotelPublicDoc | null = null;
    try {
      pub = await readHotelPublicDoc(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return queueHotelMutation({
          hotelId,
          type: 'addExpense',
          label: 'إضافة مصروف',
          target: category,
          actorName: sess.name,
          actorRole: sess.role,
          idempotencyKey: expenseId,
          payload: { expenseId, category, amount, expenseDate, note },
        });
      }
      throw err;
    }
    if (!pub) throw new Error('إعدادات الفندق غير موجودة.');
    const nextCategories = mergeExpenseCategories(pub.expenseCategories, [category]);
    const path = `hotels/${hotelId}/expenses/${expenseId}`;
    try {
      const batch = writeBatch(db);
      batch.set(hotelSubDocRef(hotelId, 'expenses', expenseId), {
        id: expenseId,
        category,
        amount,
        expenseDate,
        note,
        recordedBy: cleanText(sess.name, 80) || 'Admin',
        ownerUid: pub.ownerUid,
        createdAt: serverTimestamp(),
      });
      if (!arraysEqual(pub.expenseCategories, nextCategories)) {
        batch.update(hotelPublicRef(hotelId), {
          expenseCategories: nextCategories,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return queueHotelMutation({
          hotelId,
          type: 'addExpense',
          label: 'إضافة مصروف',
          target: category,
          actorName: sess.name,
          actorRole: sess.role,
          idempotencyKey: expenseId,
          payload: { expenseId, category, amount, expenseDate, note },
        });
      }
      handleFirestoreError(err, OperationType.CREATE, path);
    }

    expensesCache.invalidate();
    return buildFullAppState(sess);
  },

  async updateExpense(
    expenseIdRaw: string,
    payload: {
      category: string;
      amount: number | string;
      expenseDate?: string;
      note?: string;
    }
  ): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const expenseId = String(expenseIdRaw || '').trim();
    if (!isValidTenantId(expenseId)) throw new Error('معرّف المصروف غير صالح.');
    const category = cleanText(payload.category, 100);
    if (!category) throw new Error('أدخل فئة المصروف.');
    const amount = Math.round(cleanNum(payload.amount));
    if (amount <= 0 || amount > 1000000000) {
      throw new Error('أدخل مبلغ مصروف صحيح أكبر من صفر.');
    }
    const expenseDate = cleanDate(payload.expenseDate) || getIsoDateDaysFromNow(0);
    const note = cleanText(payload.note, 400);

    if (isBrowserOffline()) {
      return queueHotelMutation({
        hotelId,
        type: 'updateExpense',
        label: 'تعديل مصروف',
        target: category,
        actorName: sess.name,
        actorRole: sess.role,
        payload: { expenseId, category, amount, expenseDate, note },
      });
    }

    let pub: HotelPublicDoc | null = null;
    try {
      pub = await readHotelPublicDoc(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return queueHotelMutation({
          hotelId,
          type: 'updateExpense',
          label: 'تعديل مصروف',
          target: category,
          actorName: sess.name,
          actorRole: sess.role,
          payload: { expenseId, category, amount, expenseDate, note },
        });
      }
      throw err;
    }
    if (!pub) throw new Error('إعدادات الفندق غير موجودة.');
    const nextCategories = mergeExpenseCategories(pub.expenseCategories, [category]);
    const path = `hotels/${hotelId}/expenses/${expenseId}`;
    try {
      const batch = writeBatch(db);
      batch.update(hotelSubDocRef(hotelId, 'expenses', expenseId), {
        category,
        amount,
        expenseDate,
        note,
      });
      if (!arraysEqual(pub.expenseCategories, nextCategories)) {
        batch.update(hotelPublicRef(hotelId), {
          expenseCategories: nextCategories,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return queueHotelMutation({
          hotelId,
          type: 'updateExpense',
          label: 'تعديل مصروف',
          target: category,
          actorName: sess.name,
          actorRole: sess.role,
          payload: { expenseId, category, amount, expenseDate, note },
        });
      }
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    expensesCache.invalidate();
    return buildFullAppState(sess);
  },

  async deleteExpense(expenseIdRaw: string): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const expenseId = String(expenseIdRaw || '').trim();
    if (!isValidTenantId(expenseId)) throw new Error('معرّف المصروف غير صالح.');
    if (isBrowserOffline()) {
      return queueHotelMutation({
        hotelId,
        type: 'deleteExpense',
        label: 'حذف مصروف',
        target: expenseId,
        actorName: sess.name,
        actorRole: sess.role,
        payload: { expenseId },
      });
    }
    const path = `hotels/${hotelId}/expenses/${expenseId}`;
    try {
      await deleteDoc(hotelSubDocRef(hotelId, 'expenses', expenseId));
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return queueHotelMutation({
          hotelId,
          type: 'deleteExpense',
          label: 'حذف مصروف',
          target: expenseId,
          actorName: sess.name,
          actorRole: sess.role,
          payload: { expenseId },
        });
      }
      handleFirestoreError(err, OperationType.DELETE, path);
    }
    expensesCache.invalidate();
    return buildFullAppState(sess);
  },

  async addVoucher(payload: {
    partyName: string;
    category: string;
    amount: number | string;
    voucherDate?: string;
    note?: string;
    includeInExpenses?: boolean;
  }): Promise<{ state: AppStateResponse; voucher: VoucherRecord }> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const partyName = cleanText(payload.partyName, 120);
    if (!partyName) throw new Error('يرجى إدخال اسم المستلم أو الجهة.');
    const category = cleanText(payload.category, 100);
    if (!category) throw new Error('أدخل فئة المصروف.');
    const amount = Math.round(cleanNum(payload.amount));
    if (amount <= 0 || amount > 1000000000) {
      throw new Error('أدخل مبلغاً صحيحاً أكبر من صفر.');
    }
    const voucherDate = cleanDate(payload.voucherDate) || getIsoDateDaysFromNow(0);
    const note = cleanText(payload.note, 400);
    const includeExpense = payload.includeInExpenses !== false;
    const recordedBy = cleanText(sess.name, 80) || 'Admin';

    const voucherId = generateSafeId('vch');
    const voucherNumber = generateVoucherNumber();
    const linkedExpenseId = includeExpense ? generateSafeId('exp') : '';
    const expNote = cleanText(
      note ? `${partyName} — ${note} [سند: ${voucherNumber}]` : `${partyName} [سند: ${voucherNumber}]`,
      400
    );
    const created: VoucherRecord = {
      id: voucherId,
      voucherNumber,
      partyName,
      category,
      amount,
      voucherDate,
      note,
      recordedBy,
      linkedExpenseId,
    };

    const queueVoucherOp = async () => {
      const state = await queueHotelMutation({
        hotelId,
        type: 'addVoucher',
        label: 'إضافة سند صرف',
        target: `${partyName} (${voucherNumber})`,
        actorName: recordedBy,
        actorRole: sess.role,
        idempotencyKey: voucherId,
        payload: {
          voucherId,
          voucherNumber,
          expenseId: linkedExpenseId,
          partyName,
          category,
          amount,
          voucherDate,
          note,
          expNote,
          recordedBy,
          includeInExpenses: includeExpense,
        },
      });
      return { state, voucher: created };
    };

    if (isBrowserOffline()) {
      return queueVoucherOp();
    }

    let pub: HotelPublicDoc | null = null;
    try {
      pub = await readHotelPublicDoc(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueVoucherOp();
      throw err;
    }
    if (!pub) throw new Error('إعدادات الفندق غير موجودة.');
    const nextCategories = mergeExpenseCategories(pub.expenseCategories, [category]);

    try {
      const batch = writeBatch(db);
      batch.set(hotelSubDocRef(hotelId, 'vouchers', voucherId), {
        id: voucherId,
        voucherNumber,
        partyName,
        category,
        amount,
        voucherDate,
        note,
        recordedBy,
        linkedExpenseId,
        ownerUid: pub.ownerUid,
        createdAt: serverTimestamp(),
      });
      if (linkedExpenseId) {
        batch.set(hotelSubDocRef(hotelId, 'expenses', linkedExpenseId), {
          id: linkedExpenseId,
          category,
          amount,
          expenseDate: voucherDate,
          note: expNote,
          recordedBy,
          voucherId,
          ownerUid: pub.ownerUid,
          createdAt: serverTimestamp(),
        });
      }
      if (!arraysEqual(pub.expenseCategories, nextCategories)) {
        batch.update(hotelPublicRef(hotelId), {
          expenseCategories: nextCategories,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueVoucherOp();
      handleFirestoreError(err, OperationType.CREATE, `hotels/${hotelId}/vouchers/${voucherId}`);
    }

    vouchersCache.invalidate();
    expensesCache.invalidate();
    const state = await buildFullAppState(sess);
    return { state, voucher: created };
  },

  async deleteVoucher(voucherIdRaw: string, linkedExpenseIdRaw?: string): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const voucherId = String(voucherIdRaw || '').trim();
    if (!isValidTenantId(voucherId)) throw new Error('معرّف السند غير صالح.');
    const linkedId = String(linkedExpenseIdRaw || '').trim();

    const queueDelVoucher = async () =>
      queueHotelMutation({
        hotelId,
        type: 'deleteVoucher',
        label: 'حذف سند صرف',
        target: voucherId,
        actorName: cleanText(sess.name, 80) || 'Admin',
        actorRole: sess.role,
        payload: {
          voucherId,
          linkedExpenseId: linkedId,
        },
      });

    if (isBrowserOffline()) {
      return queueDelVoucher();
    }

    try {
      const batch = writeBatch(db);
      batch.delete(hotelSubDocRef(hotelId, 'vouchers', voucherId));
      if (linkedId && isValidTenantId(linkedId)) {
        batch.delete(hotelSubDocRef(hotelId, 'expenses', linkedId));
      }
      await batch.commit();
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueDelVoucher();
      handleFirestoreError(err, OperationType.DELETE, `hotels/${hotelId}/vouchers/${voucherId}`);
    }
    vouchersCache.invalidate();
    expensesCache.invalidate();
    return buildFullAppState(sess);
  },

  async addDailyExpense(payload: {
    category: string;
    partyName?: string;
    amount: number | string;
    expenseDate?: string;
    note?: string;
    actorTicket: string;
  }): Promise<{ voucher: VoucherRecord; expenseCategories: string[] }> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    if (!payload.actorTicket) {
      throw new Error('يرجى إدخال الرمز السري للموظف لتأكيد المصروف.');
    }
    const verifiedActor = cleanText(consumeActorTicket(sess, payload.actorTicket), 80) || sess.name;
    const category = cleanText(payload.category, 100);
    if (!category) throw new Error('أدخل فئة المصروف.');
    const amount = Math.round(cleanNum(payload.amount));
    if (amount <= 0 || amount > 1000000000) {
      throw new Error('أدخل مبلغ مصروف صحيح أكبر من صفر.');
    }
    const partyName = cleanText(payload.partyName || verifiedActor, 120) || verifiedActor;
    const expenseDate = cleanDate(payload.expenseDate) || getIsoDateDaysFromNow(0);
    const rawNote = cleanText(payload.note, 340);

    const expenseId = generateSafeId('exp');
    const voucherId = generateSafeId('vch');
    const voucherNumber = generateVoucherNumber();
    const expNote = cleanText(
      rawNote
        ? `${partyName} — ${rawNote} [سند: ${voucherNumber}]`
        : `${partyName} [سند: ${voucherNumber}]`,
      400
    );

    const buildOfflineDailyResult = async () => {
      const nextState = await queueHotelMutation({
        hotelId,
        type: 'addDailyExpense',
        label: 'مصروف يومي',
        target: `${category} — ${partyName}`,
        actorName: verifiedActor,
        actorRole: sess.role,
        idempotencyKey: voucherId,
        payload: {
          expenseId,
          voucherId,
          voucherNumber,
          partyName,
          category,
          amount,
          expenseDate,
          note: rawNote,
          expNote,
          recordedBy: verifiedActor,
        },
      });
      return {
        voucher: {
          id: voucherId,
          voucherNumber,
          partyName,
          category,
          amount,
          voucherDate: expenseDate,
          note: rawNote,
          recordedBy: verifiedActor,
          linkedExpenseId: expenseId,
        },
        expenseCategories: nextState.expenseCategories || [category],
      };
    };

    if (isBrowserOffline()) {
      return buildOfflineDailyResult();
    }

    let pub: HotelPublicDoc | null = null;
    try {
      pub = await readHotelPublicDoc(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) return buildOfflineDailyResult();
      throw err;
    }
    if (!pub) throw new Error('إعدادات الفندق غير موجودة.');
    const nextCategories = mergeExpenseCategories(pub.expenseCategories, [category]);

    try {
      const batch = writeBatch(db);
      batch.set(hotelSubDocRef(hotelId, 'expenses', expenseId), {
        id: expenseId,
        category,
        amount,
        expenseDate,
        note: expNote,
        recordedBy: verifiedActor,
        voucherId,
        ownerUid: pub.ownerUid,
        createdAt: serverTimestamp(),
      });
      batch.set(hotelSubDocRef(hotelId, 'vouchers', voucherId), {
        id: voucherId,
        voucherNumber,
        partyName,
        category,
        amount,
        voucherDate: expenseDate,
        note: rawNote,
        recordedBy: verifiedActor,
        linkedExpenseId: expenseId,
        ownerUid: pub.ownerUid,
        createdAt: serverTimestamp(),
      });
      if (!arraysEqual(pub.expenseCategories, nextCategories)) {
        batch.update(hotelPublicRef(hotelId), {
          expenseCategories: nextCategories,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return buildOfflineDailyResult();
      }
      handleFirestoreError(err, OperationType.CREATE, `hotels/${hotelId}/expenses/${expenseId}`);
    }

    expensesCache.invalidate();
    vouchersCache.invalidate();

    return {
      voucher: {
        id: voucherId,
        voucherNumber,
        partyName,
        category,
        amount,
        voucherDate: expenseDate,
        note: rawNote,
        recordedBy: verifiedActor,
        linkedExpenseId: expenseId,
      },
      expenseCategories: nextCategories,
    };
  },

  async addHrEntry(payload: {
    employeeName: string;
    kind: HrEntryKind;
    amount?: number | string;
    leaveDays?: number | string;
    fromDate?: string;
    toDate?: string;
    entryDate?: string;
    note?: string;
  }): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const employeeName = cleanText(payload.employeeName, 60);
    if (!employeeName) throw new Error('يرجى اختيار الموظف.');
    const kind: HrEntryKind = payload.kind === 'leave' ? 'leave' : 'advance';
    const note = cleanText(payload.note, 400);
    const today = getIsoDateDaysFromNow(0);

    let amount = 0;
    let leaveDays = 0;
    let fromDate = '';
    let toDate = '';
    let entryDate = cleanDate(payload.entryDate) || today;

    if (kind === 'advance') {
      amount = Math.round(cleanNum(payload.amount));
      if (amount <= 0 || amount > 1000000000) {
        throw new Error('أدخل مبلغ السلفة أكبر من صفر.');
      }
    } else {
      fromDate = cleanDate(payload.fromDate) || entryDate;
      toDate = cleanDate(payload.toDate) || fromDate;
      if (toDate < fromDate) {
        throw new Error('تاريخ نهاية الإجازة يجب أن يكون مساوياً أو بعد تاريخ البداية.');
      }
      const spanDays = calcNightsBetweenDates(fromDate, toDate) + 1;
      const providedDays = Math.round(cleanNum(payload.leaveDays));
      leaveDays = Math.max(1, Math.min(366, providedDays > 0 ? providedDays : spanDays));
      entryDate = fromDate;
    }

    const entryId = generateSafeId('hr');
    if (isBrowserOffline()) {
      return queueHotelMutation({
        hotelId,
        type: 'addHrEntry',
        label: kind === 'leave' ? 'تسجيل إجازة' : 'تسجيل سلفة',
        target: employeeName,
        actorName: sess.name,
        actorRole: sess.role,
        idempotencyKey: entryId,
        payload: { entryId, employeeName, kind, amount, leaveDays, fromDate, toDate, entryDate, note },
      });
    }

    let ownerUid = '';
    try {
      ownerUid = await resolveHotelOwnerUid(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return queueHotelMutation({
          hotelId,
          type: 'addHrEntry',
          label: kind === 'leave' ? 'تسجيل إجازة' : 'تسجيل سلفة',
          target: employeeName,
          actorName: sess.name,
          actorRole: sess.role,
          idempotencyKey: entryId,
          payload: { entryId, employeeName, kind, amount, leaveDays, fromDate, toDate, entryDate, note },
        });
      }
      throw err;
    }
    const path = `hotels/${hotelId}/hr_entries/${entryId}`;
    try {
      await setDoc(hotelSubDocRef(hotelId, 'hr_entries', entryId), {
        id: entryId,
        employeeName,
        kind,
        amount,
        leaveDays,
        fromDate,
        toDate,
        entryDate,
        note,
        ownerUid,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return queueHotelMutation({
          hotelId,
          type: 'addHrEntry',
          label: kind === 'leave' ? 'تسجيل إجازة' : 'تسجيل سلفة',
          target: employeeName,
          actorName: sess.name,
          actorRole: sess.role,
          idempotencyKey: entryId,
          payload: { entryId, employeeName, kind, amount, leaveDays, fromDate, toDate, entryDate, note },
        });
      }
      handleFirestoreError(err, OperationType.CREATE, path);
    }

    hrEntriesCache.invalidate();
    return buildFullAppState(sess);
  },

  async deleteHrEntry(entryIdRaw: string): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const entryId = String(entryIdRaw || '').trim();
    if (!isValidTenantId(entryId)) throw new Error('معرّف السجل غير صالح.');
    if (isBrowserOffline()) {
      return queueHotelMutation({
        hotelId,
        type: 'deleteHrEntry',
        label: 'حذف سجل موظف',
        target: entryId,
        actorName: sess.name,
        actorRole: sess.role,
        payload: { entryId },
      });
    }
    const path = `hotels/${hotelId}/hr_entries/${entryId}`;
    try {
      await deleteDoc(hotelSubDocRef(hotelId, 'hr_entries', entryId));
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return queueHotelMutation({
          hotelId,
          type: 'deleteHrEntry',
          label: 'حذف سجل موظف',
          target: entryId,
          actorName: sess.name,
          actorRole: sess.role,
          payload: { entryId },
        });
      }
      handleFirestoreError(err, OperationType.DELETE, path);
    }
    hrEntriesCache.invalidate();
    return buildFullAppState(sess);
  },

  async updateTaxPercent(taxRaw: number | string): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const taxPercent = Math.max(0, Math.min(100, Math.round(cleanNum(taxRaw) * 100) / 100));
    const queueTax = () =>
      queueHotelMutation({
        hotelId,
        type: 'updateTaxPercent',
        label: 'تحديث نسبة الضريبة',
        target: `${taxPercent}%`,
        actorName: sess.name,
        actorRole: sess.role,
        payload: { taxPercent },
      });

    if (isBrowserOffline()) return queueTax();

    const path = `hotels/${hotelId}/config/private`;
    try {
      await updateDoc(hotelPrivateRef(hotelId), {
        taxPercent,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueTax();
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    return buildFullAppState(sess);
  },

  async updateEmployee(
    idx: number,
    originalName: string,
    newNameRaw: string,
    newPassRaw: string,
    salaryRaw?: number | string,
    accessRoleRaw?: EmployeeAccessRole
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

    const nextHashIfChanged = newPass ? await hashPin(newPass) : '';
    const nextSalaryIfProvided =
      salaryRaw !== undefined
        ? Math.max(0, Math.min(1000000000, Math.round(cleanNum(salaryRaw))))
        : undefined;
    const nextRoleIfProvided = normalizeEmployeeAccessRole(accessRoleRaw);

    const queueEmpUpdate = async (empId?: string) => {
      const cache = await loadOfflineAuthCache(hotelId);
      if (cache) {
        await saveOfflineAuthCache(hotelId, {
          ...cache,
          employees: cache.employees.map((e) =>
            (empId && e.id === empId) || e.name === originalName
              ? {
                  ...e,
                  name: newName,
                  ...(nextHashIfChanged ? { passwordHash: nextHashIfChanged } : {}),
                  ...(nextSalaryIfProvided !== undefined ? { salary: nextSalaryIfProvided } : {}),
                  ...(nextRoleIfProvided ? { accessRole: nextRoleIfProvided } : {}),
                }
              : e
          ),
          updatedAt: Date.now(),
        });
      }
      return queueHotelMutation({
        hotelId,
        type: 'updateEmployee',
        label: 'تعديل موظف',
        target: newName,
        actorName: sess.name,
        actorRole: sess.role,
        payload: {
          empId: empId || '',
          originalName,
          newName,
          ...(nextHashIfChanged ? { passwordHash: nextHashIfChanged } : {}),
          ...(nextSalaryIfProvided !== undefined ? { salary: nextSalaryIfProvided } : {}),
          ...(nextRoleIfProvided ? { accessRole: nextRoleIfProvided } : {}),
        },
      });
    };

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const empsList = cached?.employees || [];
      let tgt = empsList.find((e) => e.name === originalName);
      if (!tgt && Number.isInteger(idx) && idx >= 0 && idx < empsList.length) tgt = empsList[idx];
      return queueEmpUpdate(tgt?.id);
    }

    let emps: EmployeeDoc[];
    try {
      emps = await readEmployeesDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        const tgt = cached?.employees.find((e) => e.name === originalName);
        return queueEmpUpdate(tgt?.id);
      }
      throw err;
    }
    let targetIdx = emps.findIndex((e) => e.name === originalName);
    if (targetIdx === -1 && Number.isInteger(idx) && idx >= 0 && idx < emps.length) {
      targetIdx = idx;
    }
    if (targetIdx === -1) throw new Error('تعذر العثور على سجل الموظف المطلوب تعديله.');
    if (emps.some((e, i) => i !== targetIdx && e.name.toLowerCase() === newName.toLowerCase())) {
      throw new Error('اسم الموظف مسجل مسبقاً.');
    }

    const target = emps[targetIdx];
    const nextHash = nextHashIfChanged || target.passwordHash;
    const nextSalary = nextSalaryIfProvided !== undefined ? nextSalaryIfProvided : Number(target.salary || 0);
    const nextRole = nextRoleIfProvided || normalizeEmployeeAccessRole(target.accessRole) || 'full';
    const nextNames = emps.map((e, i) => (i === targetIdx ? newName : e.name)).slice(0, 50);

    try {
      const batch = writeBatch(db);
      batch.update(hotelSubDocRef(hotelId, 'employees', target.id), {
        name: newName,
        passwordHash: nextHash,
        salary: nextSalary,
        accessRole: nextRole,
        updatedAt: serverTimestamp(),
      });
      batch.update(hotelPublicRef(hotelId), {
        employeeNames: nextNames,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueEmpUpdate(target.id);
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/employees/${target.id}`);
    }

    return buildFullAppState(sess);
  },

  async deleteEmployee(idx: number, name: string): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;

    const queueDelEmp = async (empId?: string) => {
      const cache = await loadOfflineAuthCache(hotelId);
      if (cache) {
        await saveOfflineAuthCache(hotelId, {
          ...cache,
          employees: cache.employees.filter((e) => !((empId && e.id === empId) || e.name === name)),
          updatedAt: Date.now(),
        });
      }
      return queueHotelMutation({
        hotelId,
        type: 'deleteEmployee',
        label: 'حذف موظف',
        target: name,
        actorName: sess.name,
        actorRole: sess.role,
        payload: { empId: empId || '', name },
      });
    };

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const empsList = cached?.employees || [];
      let tgt = empsList.find((e) => e.name === name);
      if (!tgt && Number.isInteger(idx) && idx >= 0 && idx < empsList.length) tgt = empsList[idx];
      return queueDelEmp(tgt?.id);
    }

    let emps: EmployeeDoc[];
    try {
      emps = await readEmployeesDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        const tgt = cached?.employees.find((e) => e.name === name);
        return queueDelEmp(tgt?.id);
      }
      throw err;
    }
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
      if (shouldFallbackOffline(err)) return queueDelEmp(target.id);
      handleFirestoreError(err, OperationType.DELETE, `hotels/${hotelId}/employees/${target.id}`);
    }

    return buildFullAppState(sess);
  },

  async addRoom(
    numberRaw: string,
    typeRaw: string,
    bedsRaw: string,
    imagesRaw: string[] = [],
    floorRaw = ''
  ): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const number = cleanText(numberRaw, 30);
    const type = String(typeRaw || '').trim() as RoomType;
    const beds = normalizeBedsFormula(bedsRaw, '1').slice(0, 20);
    const floor = cleanText(floorRaw, 20);
    if (!number) throw new Error('أدخل رقم الغرفة.');
    if (!ROOM_TYPES.includes(type)) throw new Error('نوع الغرفة غير صالح.');

    const queueAddRoom = async (existingRooms?: RoomData[]) => {
      const roomsList = existingRooms || [];
      if (roomsList.some((r) => r.number.toLowerCase() === number.toLowerCase())) {
        throw new Error(`رقم الغرفة (${number}) موجود مسبقاً!`);
      }
      const maxRow = roomsList.reduce((m, r) => Math.max(m, Number(r.rowIndex) || 1), 1);
      const localRowIndex = Math.max(2, maxRow + 1);
      if (localRowIndex > 5000) {
        throw new Error('تم الوصول إلى الحد الأقصى لعدد الغرف (5000).');
      }
      const localRoomId = `room_${localRowIndex}`;
      const imageRefs: string[] = [];
      const previewImages: string[] = [];
      for (const img of imagesRaw.slice(0, 6)) {
        const val = String(img || '').trim();
        if (!val) continue;
        if (val.startsWith('data:image/')) {
          imageRefs.push(await savePendingOfflineImage(hotelId, 'public', val));
          previewImages.push(val);
        } else {
          const clean = cleanExternalOrRefUrl(val);
          if (clean) {
            imageRefs.push(clean);
            previewImages.push(clean);
          }
        }
      }
      return queueHotelMutation({
        hotelId,
        type: 'addRoom',
        label: 'إضافة غرفة',
        target: `غرفة ${number}`,
        actorName: sess.name,
        actorRole: sess.role,
        idempotencyKey: `add_room_${number.toLowerCase()}`,
        payload: {
          rowIndex: localRowIndex,
          roomId: localRoomId,
          number,
          type,
          beds,
          floor,
          images: imageRefs,
          previewImages,
        },
      });
    };

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      return queueAddRoom(cached?.rooms);
    }

    let pub: HotelPublicDoc | null = null;
    let rooms: RoomDoc[];
    try {
      [pub, rooms] = await Promise.all([readHotelPublicDoc(hotelId), readRoomsDocs(hotelId)]);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        return queueAddRoom(cached?.rooms);
      }
      throw err;
    }
    if (!pub) throw new Error('إعدادات الفندق غير موجودة.');
    if (rooms.some((r) => r.number.toLowerCase() === number.toLowerCase())) {
      throw new Error(`رقم الغرفة (${number}) موجود مسبقاً!`);
    }

    const rowIndex = Math.max(2, Number(pub.nextRowCounter || 2));
    if (rowIndex > 5000) {
      throw new Error('تم الوصول إلى الحد الأقصى لعدد الغرف (5000).');
    }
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
      floor,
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

    const createdRoomId = { id: roomId };
    try {
      await runTransaction(db, async (tx) => {
        const pubSnap = await tx.get(hotelPublicRef(hotelId));
        if (!pubSnap.exists()) throw new Error('إعدادات الفندق غير موجودة.');
        const freshPub = pubSnap.data() as HotelPublicDoc;
        const freshRowIndex = Math.max(2, Number(freshPub.nextRowCounter || 2));
        if (freshRowIndex > 5000) {
          throw new Error('تم الوصول إلى الحد الأقصى لعدد الغرف (5000).');
        }
        const freshRoomId = `room_${freshRowIndex}`;
        const existingSnap = await tx.get(hotelSubDocRef(hotelId, 'rooms', freshRoomId));
        if (existingSnap.exists()) {
          throw new Error('حدث تعارض أثناء إنشاء الغرفة. يرجى المحاولة مرة أخرى.');
        }
        const roomPayload: RoomDoc = {
          ...newRoom,
          id: freshRoomId,
          rowIndex: freshRowIndex,
          ownerUid: freshPub.ownerUid,
        };
        createdRoomId.id = freshRoomId;
        tx.set(hotelSubDocRef(hotelId, 'rooms', freshRoomId), buildWritableRoomFields(roomPayload));
        tx.set(hotelSubDocRef(hotelId, 'public_rooms', freshRoomId), toPublicRoomPayload(roomPayload));
        tx.update(hotelPublicRef(hotelId), {
          nextRowCounter: freshRowIndex + 1,
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return queueAddRoom(rooms.map((r) => mapRoomDocToRoomData(r, r.images || [])));
      }
      if (
        err instanceof Error &&
        (err.message.includes('تعارض') || err.message.includes('الحد الأقصى لعدد الغرف'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.CREATE, `hotels/${hotelId}/rooms/${createdRoomId.id}`);
    }

    return buildFullAppState(sess);
  },

  async updateRoom(
    rowIndex: number,
    numberRaw: string,
    typeRaw: string,
    bedsRaw: string,
    imagesRaw?: string[],
    isMaintenance?: boolean,
    floorRaw?: string
  ): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const number = cleanText(numberRaw, 30);
    const type = String(typeRaw || '').trim() as RoomType;
    const beds = normalizeBedsFormula(bedsRaw, '1').slice(0, 20);
    const floorIfProvided = floorRaw !== undefined ? cleanText(floorRaw, 20) : undefined;
    if (!number) throw new Error('أدخل رقم الغرفة.');
    if (!ROOM_TYPES.includes(type)) throw new Error('نوع الغرفة غير صالح.');

    const queueUpdateRoom = async (existingRooms?: RoomData[]) => {
      const roomsList = existingRooms || [];
      const target = roomsList.find((r) => r.rowIndex === rowIndex);
      if (roomsList.length > 0 && !target) throw new Error('تعذر العثور على الغرفة.');
      if (roomsList.some((r) => r.rowIndex !== rowIndex && r.number.toLowerCase() === number.toLowerCase())) {
        throw new Error(`رقم الغرفة (${number}) مستخدم لغرفة أخرى!`);
      }
      if (target && typeof isMaintenance === 'boolean' && target.status === 'مشغولة' && isMaintenance) {
        throw new Error('لا يمكن وضع غرفة مشغولة تحت الصيانة.');
      }
      const qPayload: Record<string, unknown> = {
        rowIndex,
        number,
        type,
        beds,
        roomNumber: target?.number || number,
        ...(typeof isMaintenance === 'boolean' ? { isMaintenance } : {}),
        ...(floorIfProvided !== undefined ? { floor: floorIfProvided } : {}),
      };
      if (Array.isArray(imagesRaw)) {
        const refs: string[] = [];
        const previews: string[] = [];
        for (const img of imagesRaw.slice(0, 6)) {
          const val = String(img || '').trim();
          if (!val) continue;
          if (val.startsWith('data:image/')) {
            refs.push(await savePendingOfflineImage(hotelId, 'public', val));
            previews.push(val);
          } else {
            const clean = cleanExternalOrRefUrl(val);
            if (clean) {
              refs.push(clean);
              previews.push(clean);
            }
          }
        }
        qPayload.images = refs;
        qPayload.previewImages = previews;
      }
      return queueHotelMutation({
        hotelId,
        type: 'updateRoom',
        label: 'تعديل غرفة',
        target: `غرفة ${number}`,
        actorName: sess.name,
        actorRole: sess.role,
        rooms: target ? [target] : undefined,
        payload: qPayload,
      });
    };

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      return queueUpdateRoom(cached?.rooms);
    }

    let rooms: RoomDoc[];
    try {
      rooms = await readRoomsDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        return queueUpdateRoom(cached?.rooms);
      }
      throw err;
    }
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
    if (floorIfProvided !== undefined) {
      updated.floor = floorIfProvided;
    }

    if (Array.isArray(imagesRaw)) {
      updated.images = await persistMediaRefList(imagesRaw, hotelId, target.ownerUid, 6);
    }

    try {
      const batch = writeBatch(db);
      batch.set(hotelSubDocRef(hotelId, 'rooms', updated.id), buildWritableRoomFields(updated));
      batch.set(hotelSubDocRef(hotelId, 'public_rooms', updated.id), toPublicRoomPayload(updated));
      await batch.commit();
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return queueUpdateRoom(rooms.map((r) => mapRoomDocToRoomData(r, r.images || [])));
      }
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms/${updated.id}`);
    }

    return buildFullAppState(sess);
  },

  async autoAssignMissingFloors(): Promise<{ state: AppStateResponse; updatedCount: number }> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const rooms = await readRoomsDocs(hotelId);
    const infer = (numRaw: string): string => {
      const clean = String(numRaw || '').trim().toUpperCase();
      if (!clean) return '';
      if (/^G\d/.test(clean) || clean === 'G') return 'G';
      if (/^M\d/.test(clean) || clean === 'M') return 'M';
      const match = clean.match(/\d+/);
      if (!match) return '';
      const digits = match[0];
      if (digits.length === 4) {
        const f = parseInt(digits.slice(0, 2), 10);
        return f > 0 ? String(f) : 'G';
      }
      if (digits.length === 3) {
        const f = parseInt(digits[0], 10);
        return f > 0 ? String(f) : 'G';
      }
      if (digits.length <= 2 && parseInt(digits, 10) === 0) return 'G';
      return '';
    };

    const targets = rooms
      .filter((r) => !String(r.floor || '').trim())
      .map((r) => ({ room: r, inferred: infer(r.number) }))
      .filter((item) => Boolean(item.inferred));

    if (targets.length === 0) {
      return { state: await buildFullAppState(sess), updatedCount: 0 };
    }

    const chunkSize = 150;
    for (let i = 0; i < targets.length; i += chunkSize) {
      const chunk = targets.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const updated: RoomDoc = { ...item.room, floor: item.inferred };
        batch.set(hotelSubDocRef(hotelId, 'rooms', updated.id), buildWritableRoomFields(updated));
        batch.set(hotelSubDocRef(hotelId, 'public_rooms', updated.id), toPublicRoomPayload(updated));
      }
      await batch.commit();
    }

    return { state: await buildFullAppState(sess), updatedCount: targets.length };
  },

  async setRoomMaintenance(rowIndex: number, underMaintenance: boolean): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const queueMaint = async (roomsList?: RoomData[], roomNumber?: string) =>
      queueHotelMutation({
        hotelId,
        type: 'setRoomMaintenance',
        label: underMaintenance ? 'وضع غرفة تحت الصيانة' : 'إخراج غرفة من الصيانة',
        target: roomNumber ? `غرفة ${roomNumber}` : `غرفة #${rowIndex}`,
        actorName: sess.name,
        actorRole: sess.role,
        rooms: roomsList,
        payload: { rowIndex, underMaintenance, roomNumber: roomNumber || '' },
      });

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const tgt = cached?.rooms.find((r) => r.rowIndex === rowIndex);
      if (tgt && tgt.status === 'مشغولة' && underMaintenance) {
        throw new Error('لا يمكن وضع غرفة مشغولة تحت الصيانة.');
      }
      return queueMaint(cached?.rooms, tgt?.number);
    }

    let rooms: RoomDoc[];
    try {
      rooms = await readRoomsDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        const tgt = cached?.rooms.find((r) => r.rowIndex === rowIndex);
        return queueMaint(cached?.rooms, tgt?.number);
      }
      throw err;
    }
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
      if (shouldFallbackOffline(err)) {
        return queueMaint(rooms.map((r) => mapRoomDocToRoomData(r, r.images || [])), target.number);
      }
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms/${updated.id}`);
    }

    return buildFullAppState(sess);
  },

  async deleteRoom(rowIndex: number): Promise<AppStateResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const queueDelRoom = async (roomsList?: RoomData[], roomNumber?: string) =>
      queueHotelMutation({
        hotelId,
        type: 'deleteRoom',
        label: 'حذف غرفة',
        target: roomNumber ? `غرفة ${roomNumber}` : `غرفة #${rowIndex}`,
        actorName: sess.name,
        actorRole: sess.role,
        rooms: roomsList,
        payload: { rowIndex, roomNumber: roomNumber || '' },
      });

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const tgt = cached?.rooms.find((r) => r.rowIndex === rowIndex);
      if (cached?.rooms.length && !tgt) throw new Error('تعذر العثور على الغرفة.');
      return queueDelRoom(tgt ? [tgt] : undefined, tgt?.number);
    }

    let rooms: RoomDoc[];
    try {
      rooms = await readRoomsDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        const tgt = cached?.rooms.find((r) => r.rowIndex === rowIndex);
        return queueDelRoom(tgt ? [tgt] : undefined, tgt?.number);
      }
      throw err;
    }
    const target = rooms.find((r) => r.rowIndex === rowIndex);
    if (!target) throw new Error('تعذر العثور على الغرفة.');

    try {
      const batch = writeBatch(db);
      batch.delete(hotelSubDocRef(hotelId, 'rooms', target.id));
      batch.delete(hotelSubDocRef(hotelId, 'public_rooms', target.id));
      await batch.commit();
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        return queueDelRoom([mapRoomDocToRoomData(target, target.images || [])], target.number);
      }
      handleFirestoreError(err, OperationType.DELETE, `hotels/${hotelId}/rooms/${target.id}`);
    }

    return buildFullAppState(sess);
  },

  async setRoomCleaningDone(rowIndex: number): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    const queueClean = async (roomsList?: RoomData[], roomNumber?: string) =>
      queueHotelMutation({
        hotelId,
        type: 'setRoomCleaningDone',
        label: 'إتمام تنظيف الغرفة',
        target: roomNumber ? `غرفة ${roomNumber}` : `غرفة #${rowIndex}`,
        actorName: sess.name,
        actorRole: sess.role,
        rooms: roomsList,
        payload: { rowIndex, roomNumber: roomNumber || '' },
      });

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const tgt = cached?.rooms.find((r) => r.rowIndex === rowIndex);
      if (tgt) {
        if (tgt.status === 'مشغولة') throw new Error('الغرفة مشغولة حالياً ولا يمكن تحويلها.');
        if (tgt.status === 'تحت الصيانة') throw new Error('الغرفة محددة تحت الصيانة من قبل الإدارة.');
      }
      return queueClean(cached?.rooms, tgt?.number);
    }

    let rooms: RoomDoc[];
    try {
      rooms = await readRoomsDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        const tgt = cached?.rooms.find((r) => r.rowIndex === rowIndex);
        return queueClean(cached?.rooms, tgt?.number);
      }
      throw err;
    }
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
      if (shouldFallbackOffline(err)) {
        return queueClean(rooms.map((r) => mapRoomDocToRoomData(r, r.images || [])), room.number);
      }
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms/${room.id}`);
    }

    return buildFullAppState(sess);
  },

  async saveRoomBooking(data: Record<string, unknown>): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    const rowIndex = Number(data.rowIndex);
    const actor = consumeActorTicket(sess, data.actorTicket as string | undefined);
    const timestamp = formatTimestamp();
    const actionLabel = data.isEdit ? 'تمديد' : 'تسجيل سكن';
    const modifierInfo = `${actor} (${actionLabel} في ${timestamp})`;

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

    const bookingPayload = {
      rowIndex,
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
      clearReservation: data.clearReservation === true,
      isEdit: Boolean(data.isEdit),
    };

    const queueCheckin = async (roomsList?: RoomData[], targetRoom?: RoomData) => {
      const combined = (
        targetRoom?.lastModifiedBy ? `${targetRoom.lastModifiedBy} ➔ ${modifierInfo}` : modifierInfo
      ).slice(-500);
      return queueHotelMutation({
        hotelId,
        type: 'saveRoomBooking',
        label: data.isEdit ? 'تمديد سكن' : 'تسجيل سكن',
        target: targetRoom?.number ? `غرفة ${targetRoom.number}` : `غرفة #${rowIndex}`,
        actorName: actor,
        actorRole: sess.role,
        rooms: targetRoom ? [targetRoom] : roomsList,
        payload: { ...bookingPayload, lastModifiedBy: combined },
      });
    };

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const tgt = cached?.rooms.find((r) => r.rowIndex === rowIndex);
      if (tgt) {
        const curStatus = String(tgt.status || 'متاحة').trim();
        if (curStatus === 'تحت الصيانة') {
          throw new Error('الغرفة محددة تحت الصيانة من قبل الإدارة ولا يمكن تسكينها.');
        }
        if (curStatus === 'تحت التنظيف') {
          throw new Error('الغرفة تحت التنظيف. يرجى تأكيد إتمام التنظيف وإتاحتها أولاً.');
        }
      }
      return queueCheckin(cached?.rooms, tgt);
    }

    let rooms: RoomDoc[];
    try {
      rooms = await readRoomsDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        const tgt = cached?.rooms.find((r) => r.rowIndex === rowIndex);
        return queueCheckin(cached?.rooms, tgt);
      }
      throw err;
    }
    const room = rooms.find((r) => r.rowIndex === rowIndex);
    if (!room) throw new Error('تعذر العثور على الغرفة.');

    const curStatus = String(room.status || 'متاحة').trim();
    if (curStatus === 'تحت الصيانة') {
      throw new Error('الغرفة محددة تحت الصيانة من قبل الإدارة ولا يمكن تسكينها.');
    }
    if (curStatus === 'تحت التنظيف') {
      throw new Error('الغرفة تحت التنظيف. يرجى تأكيد إتمام التنظيف وإتاحتها أولاً.');
    }

    const combinedModifier = (
      room.lastModifiedBy ? `${room.lastModifiedBy} ➔ ${modifierInfo}` : modifierInfo
    ).slice(-500);

    const nextRoom: RoomDoc = {
      ...room,
      status: 'مشغولة',
      fromDate: bookingPayload.fromDate,
      toDate: bookingPayload.toDate,
      guestName: bookingPayload.guestName,
      companyName: bookingPayload.companyName,
      phone: bookingPayload.phone,
      nights: bookingPayload.nights,
      guestsCount: bookingPayload.guestsCount,
      groupPersonPrice: bookingPayload.groupPersonPrice,
      price: bookingPayload.price,
      discountPercent: '',
      discountAmount: bookingPayload.discountAmount,
      totalAmount: bookingPayload.totalAmount,
      paidAmount: bookingPayload.paidAmount,
      remainingAmount: bookingPayload.remainingAmount,
      notes: bookingPayload.notes,
      paymentMethod: bookingPayload.paymentMethod,
      lastModifiedBy: combinedModifier,
    };

    if (bookingPayload.clearReservation) {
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
      batch.update(hotelSubDocRef(hotelId, 'rooms', room.id), buildStaffRoomUpdateFields(nextRoom));
      batch.update(hotelSubDocRef(hotelId, 'public_rooms', room.id), {
        status: 'مشغولة',
        isAvailable: false,
        hasBooking: nextRoom.hasBooking,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueCheckin(undefined, room);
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
    const actor = consumeActorTicket(sess, data.actorTicket as string | undefined);
    const bookingFrom = cleanDate(data.fromDate);
    const bookingTo = cleanDate(data.toDate);
    const bookingCustomer = cleanText(data.customerName, 120);
    const bookingPhone = cleanPhone(data.phone);
    const bookingPrice = String(cleanNum(data.pricePerNight));
    const bookingPayment = cleanPayMethod(data.paymentMethod, 'FIB');
    const bookingDeposit = String(cleanNum(data.depositAmount));
    const bookingBy = cleanText(`${actor} (${formatTimestamp()})`, 200);

    const queueRes = async (roomsList?: RoomData[], roomNumber?: string) =>
      queueHotelMutation({
        hotelId,
        type: 'saveAdvanceReservation',
        label: 'حجز مسبق',
        target: roomNumber ? `غرفة ${roomNumber}` : `غرفة #${rowIndex}`,
        actorName: actor,
        actorRole: sess.role,
        rooms: roomsList,
        payload: {
          rowIndex,
          bookingFrom,
          bookingTo,
          bookingCustomer,
          bookingPhone,
          bookingPrice,
          bookingPayment,
          bookingDeposit,
          bookingBy,
        },
      });

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const tgt = cached?.rooms.find((r) => r.rowIndex === rowIndex);
      if (tgt?.status === 'تحت الصيانة') {
        throw new Error('الغرفة محددة تحت الصيانة ولا يمكن حجزها.');
      }
      return queueRes(cached?.rooms, tgt?.number);
    }

    let rooms: RoomDoc[];
    try {
      rooms = await readRoomsDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        const tgt = cached?.rooms.find((r) => r.rowIndex === rowIndex);
        return queueRes(cached?.rooms, tgt?.number);
      }
      throw err;
    }
    const room = rooms.find((r) => r.rowIndex === rowIndex);
    if (!room) throw new Error('تعذر العثور على الغرفة.');

    const resFields = {
      hasBooking: true,
      bookingStatus: 'محجوزة',
      bookingFrom,
      bookingTo,
      bookingCustomer,
      bookingPhone,
      bookingPrice,
      bookingBy,
      bookingPayment,
      bookingDeposit,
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
      if (shouldFallbackOffline(err)) {
        return queueRes(rooms.map((r) => mapRoomDocToRoomData(r, r.images || [])), room.number);
      }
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
    const queueCancel = async (roomsList?: RoomData[], roomNumber?: string) =>
      queueHotelMutation({
        hotelId,
        type: 'cancelAdvanceReservation',
        label: 'إلغاء حجز مسبق',
        target: roomNumber ? `غرفة ${roomNumber}` : `غرفة #${rowIndex}`,
        actorName: sess.name,
        actorRole: sess.role,
        rooms: roomsList,
        payload: { rowIndex, roomNumber: roomNumber || '' },
      });

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const tgt = cached?.rooms.find((r) => r.rowIndex === rowIndex);
      return queueCancel(cached?.rooms, tgt?.number);
    }

    let rooms: RoomDoc[];
    try {
      rooms = await readRoomsDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        const tgt = cached?.rooms.find((r) => r.rowIndex === rowIndex);
        return queueCancel(cached?.rooms, tgt?.number);
      }
      throw err;
    }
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
      if (shouldFallbackOffline(err)) {
        return queueCancel(rooms.map((r) => mapRoomDocToRoomData(r, r.images || [])), room.number);
      }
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

    const queueTransferRes = async (srcRoom?: RoomData, dstRoom?: RoomData) =>
      queueHotelMutation({
        hotelId,
        type: 'transferRoomReservation',
        label: 'نقل حجز',
        target:
          srcRoom && dstRoom
            ? `غرفة ${srcRoom.number} ➔ ${dstRoom.number}`
            : `غرفة #${fromRowIndex} ➔ #${toRowIndex}`,
        actorName: sess.name,
        actorRole: sess.role,
        rooms: [srcRoom, dstRoom].filter((x): x is RoomData => Boolean(x)),
        payload: { fromRowIndex, toRowIndex },
      });

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const src = cached?.rooms.find((r) => r.rowIndex === fromRowIndex);
      const dst = cached?.rooms.find((r) => r.rowIndex === toRowIndex);
      if (src && !src.hasBooking) throw new Error('لا يوجد حجز مثبت في الغرفة المصدر.');
      if (dst && dst.hasBooking) throw new Error('الغرفة الوجهة تحتوي على حجز مسبق.');
      if (dst && dst.status === 'تحت الصيانة') {
        throw new Error(`الغرفة الوجهة (${dst.number}) تحت الصيانة حالياً.`);
      }
      return queueTransferRes(src, dst);
    }

    let rooms: RoomDoc[];
    try {
      rooms = await readRoomsDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        return queueTransferRes(
          cached?.rooms.find((r) => r.rowIndex === fromRowIndex),
          cached?.rooms.find((r) => r.rowIndex === toRowIndex)
        );
      }
      throw err;
    }
    const src = rooms.find((r) => r.rowIndex === fromRowIndex);
    const dst = rooms.find((r) => r.rowIndex === toRowIndex);
    if (!src || !dst) throw new Error('تعذر العثور على الغرف المختارة.');
    if (!src.hasBooking) throw new Error('لا يوجد حجز مثبت في الغرفة المصدر.');
    if (dst.hasBooking) throw new Error('الغرفة الوجهة تحتوي على حجز مسبق.');
    if (dst.status === 'تحت الصيانة') {
      throw new Error(`الغرفة الوجهة (${dst.number}) تحت الصيانة حالياً.`);
    }

    let movedCustomer = '';
    try {
      await runTransaction(db, async (tx) => {
        const [srcSnap, dstSnap] = await Promise.all([
          tx.get(hotelSubDocRef(hotelId, 'rooms', src.id)),
          tx.get(hotelSubDocRef(hotelId, 'rooms', dst.id)),
        ]);
        if (!srcSnap.exists() || !dstSnap.exists()) {
          throw new Error('تعذر العثور على الغرف المختارة.');
        }
        const freshSrc = srcSnap.data() as RoomDoc;
        const freshDst = dstSnap.data() as RoomDoc;
        if (!freshSrc.hasBooking) throw new Error('لا يوجد حجز مثبت في الغرفة المصدر.');
        if (freshDst.hasBooking) throw new Error('الغرفة الوجهة تحتوي على حجز مسبق.');
        if (freshDst.status === 'تحت الصيانة') {
          throw new Error(`الغرفة الوجهة (${freshDst.number}) تحت الصيانة حالياً.`);
        }
        movedCustomer = freshSrc.bookingCustomer || '-';

        tx.update(hotelSubDocRef(hotelId, 'rooms', freshDst.id), {
          hasBooking: true,
          bookingStatus: 'محجوزة',
          bookingFrom: freshSrc.bookingFrom,
          bookingTo: freshSrc.bookingTo,
          bookingCustomer: freshSrc.bookingCustomer,
          bookingPhone: freshSrc.bookingPhone,
          bookingPrice: freshSrc.bookingPrice,
          bookingDeposit: freshSrc.bookingDeposit,
          bookingPayment: freshSrc.bookingPayment,
          bookingBy: cleanText(
            `${sess.name} (نقل حجز من ${freshSrc.number} إلى ${freshDst.number} - ${formatTimestamp()})`,
            200
          ),
          updatedAt: serverTimestamp(),
        });
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', freshDst.id), {
          hasBooking: true,
          updatedAt: serverTimestamp(),
        });
        tx.update(hotelSubDocRef(hotelId, 'rooms', freshSrc.id), {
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
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', freshSrc.id), {
          hasBooking: false,
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueTransferRes(src, dst);
      if (
        err instanceof Error &&
        (err.message.includes('تعذر العثور') ||
          err.message.includes('لا يوجد حجز') ||
          err.message.includes('تحتوي على حجز') ||
          err.message.includes('تحت الصيانة'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms`);
    }

    await recordAuditLog({
      action: 'نقل حجز',
      category: 'booking',
      actorName: sess.name,
      actorRole: sess.role,
      target: `غرفة ${src.number} ➔ ${dst.number}`,
      details: `نقل حجز العميل (${movedCustomer}) من غرفة ${src.number} إلى ${dst.number}`,
      hotelId,
      ownerUid: src.ownerUid,
    });

    return buildFullAppState(sess);
  },

  async settleAndCheckoutRoom(payload: {
    rowIndex: number;
    totalAmount: number;
    latePenalty?: number;
    fines?: number;
    paymentMethod: string;
    actorTicket?: string;
  }): Promise<AppStateResponse> {
    const sess = requireHotelSession();
    const hotelId = sess.hotelId;
    const actor = consumeActorTicket(sess, payload.actorTicket);
    const payMethod = cleanPayMethod(payload.paymentMethod, 'نقدي');
    const archiveId = generateSafeId('arc');
    const safeLatePenalty = clampArchiveMoney(Math.max(0, Math.round(Number(payload.latePenalty) || 0)));
    const safeFines = clampArchiveMoney(Math.max(0, Math.round(Number(payload.fines) || 0)));
    const penaltyParts: string[] = [];
    if (safeLatePenalty > 0) penaltyParts.push(`غرامة تأخيرية: ${safeLatePenalty.toLocaleString()}`);
    if (safeFines > 0) penaltyParts.push(`غرامات: ${safeFines.toLocaleString()}`);
    const penaltyNote = penaltyParts.length > 0 ? ` [${penaltyParts.join(' | ')}]` : '';

    const queueCheckout = async (tgtRoom?: RoomData) => {
      if (tgtRoom) {
        const company = String(tgtRoom.companyName || '').trim();
        const calcNights = calcNightsBetweenDates(tgtRoom.fromDate, tgtRoom.toDate);
        const nightsNum = calcNights > 0 ? calcNights : Math.max(0, Math.round(Number(tgtRoom.nights) || 0));
        const guestsNum = Math.max(1, Math.round(Number(tgtRoom.guestsCount) || 1));
        const baseTotal = Math.max(0, Math.round(Number(payload.totalAmount) || cleanNum(tgtRoom.totalAmount)));
        const safeTotal = clampArchiveMoney(baseTotal + safeLatePenalty + safeFines);
        const checkedOutBy = cleanText(`${actor} (${formatTimestamp()})`, 200);
        const localArc: ArchiveDoc = {
          id: archiveId,
          roomNumber: cleanText(tgtRoom.number, 30),
          roomType: cleanText(tgtRoom.type, 40),
          beds: cleanText(tgtRoom.beds, 20),
          fromDate: cleanDate(tgtRoom.fromDate),
          toDate: cleanDate(tgtRoom.toDate),
          guestName: cleanText(tgtRoom.guestName, 120),
          companyName: cleanText(company, 120),
          phone: cleanPhone(tgtRoom.phone),
          nights: clampArchiveInt(nightsNum, 0, 3650),
          guestsCount: clampArchiveInt(guestsNum, 1, 100),
          groupPersonPrice: company ? clampArchiveMoney(cleanNum(tgtRoom.groupPersonPrice)) : 0,
          price: clampArchiveMoney(cleanNum(tgtRoom.price)),
          discountPercent: 0,
          discountAmount: !company ? clampArchiveMoney(cleanNum(tgtRoom.discountAmount)) : 0,
          totalAmount: safeTotal,
          paidAmount: safeTotal,
          remainingAmount: 0,
          latePenalty: safeLatePenalty,
          fines: safeFines,
          paymentMethod: company ? 'كروب / شركة' : payMethod,
          notes: cleanText(`${tgtRoom.notes}${penaltyNote} [إخلاء متزامن من العمل دون إنترنت]`, 700),
          lastModifiedBy: cleanText(tgtRoom.lastModifiedBy, 500),
          checkedOutBy,
          totalDisplay: company && safeTotal <= 0 ? 'حساب شركة' : String(safeTotal),
          checkoutDay: extractCheckoutDay(checkedOutBy, tgtRoom.toDate),
          ownerUid: auth.currentUser?.uid || '',
        };
        const existingArc = (await loadArchiveSnapshot<ArchiveDoc>(hotelId)) || [];
        if (!existingArc.some((a) => a.id === archiveId)) {
          await saveArchiveSnapshot(hotelId, [...existingArc, localArc]);
        }
        invalidateArchiveCache();
      }
      return queueHotelMutation({
        hotelId,
        type: 'settleAndCheckoutRoom',
        label: 'إخلاء وتصفية حساب',
        target: tgtRoom?.number ? `غرفة ${tgtRoom.number}` : `غرفة #${payload.rowIndex}`,
        actorName: actor,
        actorRole: sess.role,
        idempotencyKey: archiveId,
        rooms: tgtRoom ? [tgtRoom] : undefined,
        payload: {
          rowIndex: payload.rowIndex,
          roomNumber: tgtRoom?.number || '',
          archiveId,
          totalAmount: Math.max(0, Math.round(Number(payload.totalAmount) || 0)),
          latePenalty: safeLatePenalty,
          fines: safeFines,
          paymentMethod: payMethod,
        },
      });
    };

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const tgt = cached?.rooms.find((r) => r.rowIndex === payload.rowIndex);
      if (tgt && tgt.status !== 'مشغولة') {
        throw new Error(`الغرفة (${tgt.number}) ليست مشغولة حالياً ولا يمكن إخلاؤها.`);
      }
      return queueCheckout(tgt);
    }

    let rooms: RoomDoc[];
    try {
      rooms = await readRoomsDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        return queueCheckout(cached?.rooms.find((r) => r.rowIndex === payload.rowIndex));
      }
      throw err;
    }
    const room = rooms.find((r) => r.rowIndex === payload.rowIndex);
    if (!room) throw new Error('تعذر العثور على الغرفة.');
    if (room.status !== 'مشغولة') {
      throw new Error(`الغرفة (${room.number}) ليست مشغولة حالياً ولا يمكن إخلاؤها.`);
    }

    let settledCompany = '';
    let settledGuest = '';
    let settledTotal = 0;

    try {
      await runTransaction(db, async (tx) => {
        const roomSnap = await tx.get(hotelSubDocRef(hotelId, 'rooms', room.id));
        if (!roomSnap.exists()) throw new Error('تعذر العثور على الغرفة.');
        const freshRoom = roomSnap.data() as RoomDoc;
        if (freshRoom.status !== 'مشغولة') {
          throw new Error(`تم إخلاء الغرفة (${freshRoom.number}) مسبقاً أو ليست مشغولة حالياً.`);
        }

        const company = String(freshRoom.companyName || '').trim();
        const calcNights = calcNightsBetweenDates(freshRoom.fromDate, freshRoom.toDate);
        const nightsNum =
          calcNights > 0 ? calcNights : Math.max(0, Math.round(Number(freshRoom.nights) || 0));
        const guestsNum = Math.max(1, Math.round(Number(freshRoom.guestsCount) || 1));

        const pricing = computeStayPricing({
          companyName: company,
          nights: nightsNum,
          guestsCount: guestsNum,
          personPrice: cleanNum(freshRoom.groupPersonPrice),
          baseNightlyPrice: cleanNum(freshRoom.price),
          discountType: cleanNum(freshRoom.discountAmount) > 0 ? 'amount' : 'percent',
          discountInput:
            cleanNum(freshRoom.discountAmount) > 0
              ? cleanNum(freshRoom.discountAmount)
              : cleanNum(freshRoom.discountPercent),
          paidInput: cleanNum(freshRoom.paidAmount),
        });

        const storedTotal = cleanNum(freshRoom.totalAmount);
        const baseComputedTotal = company
          ? pricing.finalTotal > 0
            ? pricing.finalTotal
            : storedTotal
          : payload.totalAmount > 0
            ? Math.round(payload.totalAmount)
            : pricing.finalTotal > 0
              ? pricing.finalTotal
              : storedTotal;
        const computedTotal = baseComputedTotal + safeLatePenalty + safeFines;

        const discNote =
          !company && pricing.discountAmount > 0
            ? ` (بعد خصم ${pricing.discountAmount.toLocaleString()} دينار)`
            : '';

        const safeComputedTotal = clampArchiveMoney(computedTotal);
        const checkedOutBy = cleanText(`${actor} (${formatTimestamp()})`, 200);
        const archiveDocPayload = {
          id: archiveId,
          roomNumber: cleanText(freshRoom.number, 30),
          roomType: cleanText(freshRoom.type, 40),
          beds: cleanText(freshRoom.beds, 20),
          fromDate: cleanDate(freshRoom.fromDate),
          toDate: cleanDate(freshRoom.toDate),
          guestName: cleanText(freshRoom.guestName, 120),
          companyName: cleanText(company, 120),
          phone: cleanPhone(freshRoom.phone),
          nights: clampArchiveInt(nightsNum, 0, 3650),
          guestsCount: clampArchiveInt(guestsNum, 1, 100),
          groupPersonPrice: company && pricing.personPrice > 0 ? clampArchiveMoney(pricing.personPrice) : 0,
          price: pricing.nightlyRate > 0 ? clampArchiveMoney(pricing.nightlyRate) : 0,
          discountPercent: 0,
          discountAmount: !company && pricing.discountAmount > 0 ? clampArchiveMoney(pricing.discountAmount) : 0,
          totalAmount: safeComputedTotal,
          paidAmount: safeComputedTotal,
          remainingAmount: 0,
          latePenalty: safeLatePenalty,
          fines: safeFines,
          paymentMethod: company ? 'كروب / شركة' : payMethod,
          notes: cleanText(
            `${freshRoom.notes}${penaltyNote} ${
              company
                ? `[إخلاء نزيل كروب/شركة: ${company}]`
                : `[تمت تصفية الحساب والإخلاء - الدفع: ${payMethod}${discNote}]`
            }`,
            700
          ),
          lastModifiedBy: cleanText(freshRoom.lastModifiedBy, 500),
          checkedOutBy,
          totalDisplay: company && safeComputedTotal <= 0 ? 'حساب شركة' : String(safeComputedTotal),
          checkoutDay: extractCheckoutDay(checkedOutBy, freshRoom.toDate),
          ownerUid: freshRoom.ownerUid,
          createdAt: serverTimestamp(),
        };

        settledCompany = company;
        settledGuest = freshRoom.guestName || '-';
        settledTotal = safeComputedTotal;

        const cleanedRoom = emptyCleaningRoomFields(freshRoom);
        tx.set(hotelSubDocRef(hotelId, 'archive', archiveId), archiveDocPayload);
        tx.update(hotelSubDocRef(hotelId, 'rooms', freshRoom.id), buildStaffRoomUpdateFields(cleanedRoom));
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', freshRoom.id), {
          status: 'تحت التنظيف',
          isAvailable: false,
          updatedAt: serverTimestamp(),
        });
      });
      invalidateArchiveCache();
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueCheckout(room);
      if (err instanceof Error && (err.message.includes('تم إخلاء الغرفة') || err.message.includes('تعذر العثور'))) {
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, `hotels/${hotelId}/archive/${archiveId}`);
    }

    await recordAuditLog({
      action: 'إخلاء وتصفية حساب',
      category: 'checkout',
      actorName: actor,
      actorRole: sess.role,
      target: `غرفة ${room.number}`,
      details: `النزيل: ${settledGuest}${settledCompany ? ` (${settledCompany})` : ''} | المبلغ: ${settledTotal.toLocaleString()}${penaltyNote} | ${settledCompany ? 'كروب / شركة' : payMethod}`,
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

    const queueTransferGuest = async (srcRoom?: RoomData, dstRoom?: RoomData) =>
      queueHotelMutation({
        hotelId,
        type: 'transferOccupiedGuest',
        label: 'نقل نزيل',
        target:
          srcRoom && dstRoom
            ? `غرفة ${srcRoom.number} ➔ ${dstRoom.number}`
            : `غرفة #${fromRowIndex} ➔ #${toRowIndex}`,
        actorName: sess.name,
        actorRole: sess.role,
        rooms: [srcRoom, dstRoom].filter((x): x is RoomData => Boolean(x)),
        payload: { fromRowIndex, toRowIndex },
      });

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const src = cached?.rooms.find((r) => r.rowIndex === fromRowIndex);
      const dst = cached?.rooms.find((r) => r.rowIndex === toRowIndex);
      if (src && src.status !== 'مشغولة') {
        throw new Error(`الغرفة المصدر (${src.number}) ليست مشغولة حالياً.`);
      }
      if (dst && dst.status !== 'متاحة') {
        throw new Error(`الغرفة الوجهة (${dst.number}) ليست متاحة حالياً (${dst.status}).`);
      }
      return queueTransferGuest(src, dst);
    }

    let rooms: RoomDoc[];
    try {
      rooms = await readRoomsDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        return queueTransferGuest(
          cached?.rooms.find((r) => r.rowIndex === fromRowIndex),
          cached?.rooms.find((r) => r.rowIndex === toRowIndex)
        );
      }
      throw err;
    }
    const src = rooms.find((r) => r.rowIndex === fromRowIndex);
    const dst = rooms.find((r) => r.rowIndex === toRowIndex);
    if (!src || !dst) throw new Error('تعذر العثور على الغرف المختارة.');

    let movedGuest = '';
    try {
      await runTransaction(db, async (tx) => {
        const [srcSnap, dstSnap] = await Promise.all([
          tx.get(hotelSubDocRef(hotelId, 'rooms', src.id)),
          tx.get(hotelSubDocRef(hotelId, 'rooms', dst.id)),
        ]);
        if (!srcSnap.exists() || !dstSnap.exists()) {
          throw new Error('تعذر العثور على الغرف المختارة.');
        }
        const freshSrc = srcSnap.data() as RoomDoc;
        const freshDst = dstSnap.data() as RoomDoc;
        if (freshSrc.status !== 'مشغولة') {
          throw new Error(`الغرفة المصدر (${freshSrc.number}) ليست مشغولة حالياً.`);
        }
        if (freshDst.status !== 'متاحة') {
          throw new Error(`الغرفة الوجهة (${freshDst.number}) ليست متاحة حالياً (${freshDst.status}).`);
        }

        const log = `${sess.name} (نقل نزيل من غرفة ${freshSrc.number} إلى غرفة ${freshDst.number} في ${formatTimestamp()})`;
        const prevHist = (freshSrc.lastModifiedBy ? `${freshSrc.lastModifiedBy} ➔ ${log}` : log).slice(-500);
        movedGuest = freshSrc.guestName || '-';

        const dstUpdated: RoomDoc = {
          ...freshDst,
          status: 'مشغولة',
          fromDate: freshSrc.fromDate,
          toDate: freshSrc.toDate,
          guestName: freshSrc.guestName,
          companyName: freshSrc.companyName,
          phone: freshSrc.phone,
          nights: freshSrc.nights,
          guestsCount: freshSrc.guestsCount,
          groupPersonPrice: freshSrc.groupPersonPrice || '',
          price: freshSrc.price,
          discountPercent: freshSrc.discountPercent || '',
          discountAmount: freshSrc.discountAmount || '',
          totalAmount: freshSrc.totalAmount || '',
          paidAmount: freshSrc.paidAmount,
          remainingAmount: freshSrc.remainingAmount,
          notes: freshSrc.notes,
          paymentMethod: freshSrc.paymentMethod,
          lastModifiedBy: prevHist,
        };

        const srcCleared = emptyCleaningRoomFields(freshSrc);
        tx.update(hotelSubDocRef(hotelId, 'rooms', freshDst.id), buildStaffRoomUpdateFields(dstUpdated));
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', freshDst.id), {
          status: 'مشغولة',
          isAvailable: false,
          updatedAt: serverTimestamp(),
        });
        tx.update(hotelSubDocRef(hotelId, 'rooms', freshSrc.id), buildStaffRoomUpdateFields(srcCleared));
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', freshSrc.id), {
          status: 'تحت التنظيف',
          isAvailable: false,
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueTransferGuest(src, dst);
      if (
        err instanceof Error &&
        (err.message.includes('تعذر العثور') ||
          err.message.includes('ليست مشغولة') ||
          err.message.includes('ليست متاحة'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/rooms`);
    }

    await recordAuditLog({
      action: 'نقل نزيل',
      category: 'checkin',
      actorName: sess.name,
      actorRole: sess.role,
      target: `غرفة ${src.number} ➔ ${dst.number}`,
      details: `نقل النزيل (${movedGuest}) من غرفة ${src.number} إلى ${dst.number}`,
      hotelId,
      ownerUid: src.ownerUid,
    });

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
    const stamp = cleanText(
      checkoutStamp || `${sess.name} (إخلاء كروب ${target} في ${formatTimestamp()})`,
      200
    );
    const grpKey = generateSafeId('grp');

    const queueGroupCheckout = async (matchedRooms?: RoomData[]) => {
      if (matchedRooms && matchedRooms.length > 0) {
        const existingArc = (await loadArchiveSnapshot<ArchiveDoc>(hotelId)) || [];
        const additions: ArchiveDoc[] = [];
        for (const r of matchedRooms) {
          const arcId = `${grpKey}_${r.id || `room_${r.rowIndex}`}`.slice(0, 120);
          if (existingArc.some((a) => a.id === arcId)) continue;
          const calcNights = calcNightsBetweenDates(r.fromDate, r.toDate);
          const nightsNum = calcNights > 0 ? calcNights : Math.max(0, Math.round(Number(r.nights) || 0));
          const guestsNum = Math.max(1, Math.round(Number(r.guestsCount) || 1));
          const safeTotal = clampArchiveMoney(cleanNum(r.totalAmount));
          additions.push({
            id: arcId,
            roomNumber: cleanText(r.number, 30),
            roomType: cleanText(r.type, 40),
            beds: cleanText(r.beds, 20),
            fromDate: cleanDate(r.fromDate),
            toDate: cleanDate(r.toDate),
            guestName: cleanText(r.guestName, 120),
            companyName: target,
            phone: cleanPhone(r.phone),
            nights: clampArchiveInt(nightsNum, 0, 3650),
            guestsCount: clampArchiveInt(guestsNum, 1, 100),
            groupPersonPrice: clampArchiveMoney(cleanNum(r.groupPersonPrice)),
            price: clampArchiveMoney(cleanNum(r.price)),
            discountPercent: 0,
            discountAmount: 0,
            totalAmount: safeTotal,
            paidAmount: safeTotal,
            remainingAmount: 0,
            paymentMethod: 'كروب / شركة',
            notes: cleanText(`${r.notes} [إخلاء جماعي لكروب/شركة: ${target}]`, 700),
            lastModifiedBy: cleanText(r.lastModifiedBy, 500),
            checkedOutBy: stamp,
            totalDisplay: safeTotal > 0 ? String(safeTotal) : 'حساب شركة',
            checkoutDay: extractCheckoutDay(stamp, r.toDate),
            ownerUid: auth.currentUser?.uid || '',
          });
        }
        if (additions.length > 0) {
          await saveArchiveSnapshot(hotelId, [...existingArc, ...additions]);
          invalidateArchiveCache();
        }
      }
      return queueHotelMutation({
        hotelId,
        type: 'checkoutCompanyGroupRooms',
        label: 'إخلاء كروب جماعي',
        target,
        actorName: sess.name,
        actorRole: sess.role,
        idempotencyKey: grpKey,
        rooms: matchedRooms,
        payload: { companyName: target, checkoutStamp: stamp },
      });
    };

    if (isBrowserOffline()) {
      const cached = await loadProjectedAppState(hotelId);
      const matched = cached?.rooms.filter(
        (r) => r.status === 'مشغولة' && String(r.companyName || '').trim() === target
      );
      if (!matched || matched.length === 0) {
        throw new Error(`لا توجد غرف مشغولة حالياً تابعة للكروب (${target}).`);
      }
      return queueGroupCheckout(matched);
    }

    let rooms: RoomDoc[];
    try {
      rooms = await readRoomsDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) {
        const cached = await loadProjectedAppState(hotelId);
        const matched = cached?.rooms.filter(
          (r) => r.status === 'مشغولة' && String(r.companyName || '').trim() === target
        );
        return queueGroupCheckout(matched);
      }
      throw err;
    }
    const matched = rooms.filter(
      (r) => r.status === 'مشغولة' && String(r.companyName || '').trim() === target
    );
    if (matched.length === 0) {
      throw new Error(`لا توجد غرف مشغولة حالياً تابعة للكروب (${target}).`);
    }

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
        const archiveId = `${grpKey}_${r.id}`.slice(0, 120);

        const safeGroupTotal = clampArchiveMoney(finalGroupTotal);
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
          nights: clampArchiveInt(nightsNum, 0, 3650),
          guestsCount: clampArchiveInt(guestsNum, 1, 100),
          groupPersonPrice: pricing.personPrice > 0 ? clampArchiveMoney(pricing.personPrice) : 0,
          price: pricing.nightlyRate > 0 ? clampArchiveMoney(pricing.nightlyRate) : 0,
          discountPercent: 0,
          discountAmount: 0,
          totalAmount: safeGroupTotal,
          paidAmount: safeGroupTotal,
          remainingAmount: 0,
          paymentMethod: 'كروب / شركة',
          notes: cleanText(`${r.notes} [إخلاء جماعي لكروب/شركة: ${target}]`, 700),
          lastModifiedBy: cleanText(r.lastModifiedBy, 500),
          checkedOutBy: stamp,
          totalDisplay: safeGroupTotal > 0 ? String(safeGroupTotal) : 'حساب شركة',
          checkoutDay: extractCheckoutDay(stamp, r.toDate),
          ownerUid: r.ownerUid,
          createdAt: serverTimestamp(),
        });

        const cleanedRoom = emptyCleaningRoomFields(r);
        batch.update(hotelSubDocRef(hotelId, 'rooms', r.id), buildStaffRoomUpdateFields(cleanedRoom));
        batch.update(hotelSubDocRef(hotelId, 'public_rooms', r.id), {
          status: 'تحت التنظيف',
          isAvailable: false,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      invalidateArchiveCache();
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueGroupCheckout(matched);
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

    const queueUndo = async () => {
      if (payload.type === 'multi_rooms_snapshot' && payload.companyName && payload.checkoutStamp) {
        const existingArc = (await loadArchiveSnapshot<ArchiveDoc>(hotelId)) || [];
        const comp = String(payload.companyName).trim();
        const stamp = String(payload.checkoutStamp).trim();
        const filtered = existingArc.filter(
          (a) => !(a.companyName === comp && a.checkedOutBy === stamp)
        );
        if (filtered.length !== existingArc.length) {
          await saveArchiveSnapshot(hotelId, filtered);
          invalidateArchiveCache();
        }
      }
      return queueHotelMutation({
        hotelId,
        type: 'restoreUndoSnapshot',
        label: 'تراجع عن عملية',
        target: payload.companyName || (payload.roomSnapshot?.room?.number ? `غرفة ${payload.roomSnapshot.room.number}` : 'استعادة حالة'),
        actorName: sess.name,
        actorRole: sess.role,
        payload: { undoPayload: payload },
      });
    };

    if (isBrowserOffline()) {
      return queueUndo();
    }

    let rooms: RoomDoc[];
    try {
      rooms = await readRoomsDocs(hotelId);
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueUndo();
      throw err;
    }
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
      batch.update(hotelSubDocRef(hotelId, 'rooms', existing.id), buildStaffRoomUpdateFields(merged));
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
        const currentUid = auth.currentUser?.uid || '';
        const comp = String(payload.companyName).trim();
        const stamp = String(payload.checkoutStamp).trim();
        const archive = await readArchiveDocs(hotelId, true);
        for (const a of archive) {
          if (
            currentUid &&
            a.ownerUid === currentUid &&
            a.companyName === comp &&
            a.checkedOutBy === stamp
          ) {
            batch.delete(hotelSubDocRef(hotelId, 'archive', a.id));
          }
        }
      }
    }

    try {
      await batch.commit();
      invalidateArchiveCache();
    } catch (err) {
      if (shouldFallbackOffline(err)) return queueUndo();
      handleFirestoreError(err, OperationType.WRITE, `hotels/${hotelId}/rooms`);
    }

    return buildFullAppState(sess);
  },

  async getArchivedCompanyGroups(): Promise<{ groups: ArchivedGroupSummary[] }> {
    const sess = requireHotelSession();
    const archive = isBrowserOffline()
      ? ((await loadArchiveSnapshot<ArchiveDoc>(sess.hotelId)) || [])
      : await readArchiveDocs(sess.hotelId, true).catch(async (err) => {
          if (shouldFallbackOffline(err)) {
            return (await loadArchiveSnapshot<ArchiveDoc>(sess.hotelId)) || [];
          }
          throw err;
        });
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
    const sess = requireHotelSession();
    const companyName = String(companyNameRaw || '').trim();
    const checkoutDay = String(checkoutDayRaw || '').trim();
    if (!companyName) throw new Error('أدخل اسم الشركة أو الكروب.');

    const archive = isBrowserOffline()
      ? ((await loadArchiveSnapshot<ArchiveDoc>(sess.hotelId)) || [])
      : await readArchiveDocs(sess.hotelId, true).catch(async (err) => {
          if (shouldFallbackOffline(err)) {
            return (await loadArchiveSnapshot<ArchiveDoc>(sess.hotelId)) || [];
          }
          throw err;
        });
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

    rooms.sort((a, b) => compareRoomNumbers(a.number, b.number));
    return { companyName, checkoutDay, rooms };
  },

  async getCheckoutReportByRoom(
    fromRaw: string,
    toRaw: string,
    forceRefresh = false
  ): Promise<CheckoutReportResponse> {
    const sess = requireAdminSession();
    const fromStr = cleanDate(fromRaw);
    const toStr = cleanDate(toRaw);
    if (!fromStr || !toStr) throw new Error('صيغة التاريخ غير صالحة.');

    const loadOfflineReportSources = async () => {
      const [cached, arc] = await Promise.all([
        loadProjectedAppState(sess.hotelId),
        loadArchiveSnapshot<ArchiveDoc>(sess.hotelId),
      ]);
      const localRoomDocs: RoomDoc[] = (cached?.rooms || []).map((r) => ({
        ...r,
        ownerUid: auth.currentUser?.uid || '',
      }));
      const localEmpDocs: EmployeeDoc[] = (cached?.employees || []).map((e) => ({
        id: e.id || e.name,
        name: e.name,
        passwordHash: '',
        salary: Number(e.salary || 0),
        ownerUid: auth.currentUser?.uid || '',
      }));
      const localExpDocs: ExpenseDoc[] = (cached?.expenses || []).map((x) => ({
        id: x.id,
        category: x.category,
        amount: Number(x.amount || 0),
        expenseDate: x.expenseDate,
        note: x.note || '',
        recordedBy: x.recordedBy || '',
        voucherId: x.voucherId || '',
        ownerUid: auth.currentUser?.uid || '',
      }));
      const localHrDocs: HrEntryDoc[] = (cached?.hrEntries || []).map((h) => ({
        id: h.id,
        employeeName: h.employeeName,
        kind: h.kind,
        amount: Number(h.amount || 0),
        leaveDays: Number(h.leaveDays || 0),
        fromDate: h.fromDate || '',
        toDate: h.toDate || '',
        entryDate: h.entryDate || '',
        note: h.note || '',
        ownerUid: auth.currentUser?.uid || '',
      }));
      const localPriv = {
        taxPercent: Number(cached?.taxPercent || 0),
      } as HotelPrivateDoc;
      return [localPriv, localRoomDocs, arc || [], localEmpDocs, localExpDocs, localHrDocs] as const;
    };

    const [priv, roomDocs, archiveDocs, employeeDocs, expenseDocs, hrDocs] = isBrowserOffline()
      ? await loadOfflineReportSources()
      : await Promise.all([
          readHotelPrivateDoc(sess.hotelId),
          readRoomsDocs(sess.hotelId),
          readArchiveDocs(sess.hotelId, forceRefresh),
          readEmployeesDocs(sess.hotelId),
          readExpensesDocs(sess.hotelId),
          readHrEntriesDocs(sess.hotelId),
        ]).catch(async (err) => {
          if (shouldFallbackOffline(err)) return loadOfflineReportSources();
          throw err;
        });

    const stats: Record<string, { room: string; count: number; totalAmount: number }> = {};
    for (const r of roomDocs) {
      if (r.number && !stats[r.number]) {
        stats[r.number] = { room: r.number, count: 0, totalAmount: 0 };
      }
    }

    const empSalaryMap: Record<string, number> = {};
    const empAdvancesMap: Record<string, number> = {};
    const empLeavesMap: Record<string, number> = {};
    const empStats: Record<
      string,
      { name: string; count: number; totalAmount: number; byPayment: Record<string, number> }
    > = {};

    let totalSalaries = 0;
    for (const emp of employeeDocs) {
      const n = String(emp.name || '').trim();
      const sal = Math.max(0, Number(emp.salary || 0));
      if (n) {
        empSalaryMap[n] = sal;
        totalSalaries += sal;
        if (!empStats[n]) {
          empStats[n] = { name: n, count: 0, totalAmount: 0, byPayment: {} };
        }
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
    let totalLatePenalty = 0;
    let totalFines = 0;

    for (const entry of archiveDocs) {
      const d = extractCheckoutDay(entry.checkedOutBy, entry.toDate);
      if (!entry.roomNumber || !d || d < fromStr || d > toStr) continue;
      const amount = Number(entry.paidAmount || entry.totalAmount || 0);
      totalLatePenalty += Math.max(0, Number(entry.latePenalty || 0));
      totalFines += Math.max(0, Number(entry.fines || 0));
      if (!stats[entry.roomNumber]) {
        stats[entry.roomNumber] = { room: entry.roomNumber, count: 0, totalAmount: 0 };
      }
      stats[entry.roomNumber].count += 1;
      stats[entry.roomNumber].totalAmount += amount;
      grandTotalCount += 1;
      grandTotalAmount += amount;

      const pmKey = entry.companyName
        ? 'كروب / شركة'
        : cleanPayMethod(entry.paymentMethod, 'نقدي');
      if (amount > 0) {
        paymentSummary[pmKey] = (paymentSummary[pmKey] || 0) + amount;
      }

      const rawActor = entry.checkedOutBy
        ? parseTrackingToken(entry.checkedOutBy).actorName
        : '';
      const lastStep = entry.lastModifiedBy
        ? entry.lastModifiedBy.split('➔').map((s) => s.trim()).filter(Boolean).pop() || ''
        : '';
      const fallbackActor = lastStep ? parseTrackingToken(lastStep).actorName : '';
      const actorName = (rawActor && rawActor !== 'النظام' ? rawActor : fallbackActor) || 'Admin';

      if (!empStats[actorName]) {
        empStats[actorName] = { name: actorName, count: 0, totalAmount: 0, byPayment: {} };
      }
      empStats[actorName].count += 1;
      empStats[actorName].totalAmount += amount;
      if (amount > 0) {
        empStats[actorName].byPayment[pmKey] =
          (empStats[actorName].byPayment[pmKey] || 0) + amount;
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

    // Period Expenses
    const filteredExpenses: ExpenseRecord[] = [];
    const expCatMap: Record<string, ExpenseCategorySummary> = {};
    let totalExpenses = 0;
    for (const x of expenseDocs) {
      if (!x.expenseDate || x.expenseDate < fromStr || x.expenseDate > toStr) continue;
      const amt = Math.max(0, Number(x.amount || 0));
      filteredExpenses.push({
        id: x.id,
        category: x.category,
        amount: amt,
        expenseDate: x.expenseDate,
        note: x.note || '',
        recordedBy: x.recordedBy || '',
        voucherId: x.voucherId || '',
      });
      totalExpenses += amt;
      if (!expCatMap[x.category]) {
        expCatMap[x.category] = { category: x.category, totalAmount: 0, count: 0 };
      }
      expCatMap[x.category].totalAmount += amt;
      expCatMap[x.category].count += 1;
    }
    const expensesByCategory = Object.values(expCatMap).sort(
      (a, b) => b.totalAmount - a.totalAmount
    );

    // Period HR Advances & Leaves
    const hrAdvances: HrEntry[] = [];
    const hrLeaves: HrEntry[] = [];
    let totalAdvances = 0;
    for (const h of hrDocs) {
      const entryDate = h.entryDate || h.fromDate || '';
      if (!entryDate || entryDate < fromStr || entryDate > toStr) continue;
      const item: HrEntry = {
        id: h.id,
        employeeName: h.employeeName,
        kind: h.kind,
        amount: Number(h.amount || 0),
        leaveDays: Number(h.leaveDays || 0),
        fromDate: h.fromDate || '',
        toDate: h.toDate || '',
        entryDate,
        note: h.note || '',
      };
      if (h.kind === 'advance') {
        hrAdvances.push(item);
        totalAdvances += item.amount;
        empAdvancesMap[h.employeeName] = (empAdvancesMap[h.employeeName] || 0) + item.amount;
      } else {
        hrLeaves.push(item);
        empLeavesMap[h.employeeName] = (empLeavesMap[h.employeeName] || 0) + item.leaveDays;
      }
    }

    const taxPercent = Math.max(0, Math.min(100, Number(priv.taxPercent || 0)));
    const profitBeforeTax = grandTotalAmount - totalExpenses - totalSalaries - totalAdvances;
    const taxAmount = profitBeforeTax > 0 ? Math.round((profitBeforeTax * taxPercent) / 100) : 0;
    const netProfit = profitBeforeTax - taxAmount;

    const rooms = Object.values(stats).sort((a, b) => compareRoomNumbers(a.room, b.room));

    const employees = Object.values(empStats)
      .map((e) => ({
        ...e,
        salary: empSalaryMap[e.name] ?? 0,
        advancesTotal: empAdvancesMap[e.name] ?? 0,
        leaveDaysTotal: empLeavesMap[e.name] ?? 0,
      }))
      .sort((a, b) => {
        if (b.totalAmount !== a.totalAmount) return b.totalAmount - a.totalAmount;
        if (b.count !== a.count) return b.count - a.count;
        return a.name.localeCompare(b.name);
      });

    return {
      rooms,
      employees,
      grandTotalCount,
      grandTotalAmount,
      totalLatePenalty,
      totalFines,
      paymentSummary,
      activeAdvanceSummary,
      activeAdvanceTotal,
      expenses: filteredExpenses,
      expensesByCategory,
      totalExpenses,
      hrAdvances,
      hrLeaves,
      totalAdvances,
      totalSalaries,
      taxPercent,
      profitBeforeTax,
      taxAmount,
      netProfit,
    };
  },

  async savePlayConfig(config: PlayStoreConfig): Promise<AppStateResponse> {
    const sess = requireAdminSession();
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
    const normalizedCfg = normalizePlayConfigBrand({
      packageName: pkg,
      sha256Fingerprints: rawFingerprints.slice(0, 10).map((f) => f.toUpperCase()),
      appName: cleanText(config.appName, 60) || DEFAULT_PLAY_CONFIG.appName,
      shortName: cleanText(config.shortName, 12) || 'RTM',
      versionName: cleanText(config.versionName, 20) || '1.0.0',
    });

    const queuePlayCfg = () =>
      queueHotelMutation({
        hotelId: sess.hotelId,
        type: 'savePlayConfig',
        label: 'تحديث إعدادات التطبيق',
        target: normalizedCfg.appName,
        actorName: sess.name,
        actorRole: sess.role,
        payload: { playConfig: normalizedCfg },
      });

    if (isBrowserOffline()) {
      return queuePlayCfg();
    }

    try {
      await persistPlayConfigDoc(
        normalizedCfg,
        {
          actorName: sess.name,
          actorRole: sess.role,
        },
        sess.hotelId
      );
    } catch (err) {
      if (shouldFallbackOffline(err)) return queuePlayCfg();
      throw err;
    }
    return buildFullAppState(sess);
  },

  async saveDeveloperPlayConfig(payload: {
    config: PlayStoreConfig;
  }): Promise<{ playConfig: PlayStoreConfig; appState?: AppStateResponse }> {
    const devUser = await ensureVerifiedDeveloper();
    const hotelId = await requireActiveHotelId();
    const ownerUid = await resolveHotelOwnerUid(hotelId);

    const playConfig = await persistPlayConfigDoc(
      payload.config,
      {
        actorName: devUser.displayName || devUser.email,
        actorRole: 'ADMIN',
      },
      hotelId
    );

    await recordAuditLog({
      action: 'تحديث إعدادات المطور',
      category: 'license',
      actorName: devUser.email,
      actorRole: 'ADMIN',
      target: hotelId,
      details: `تحديث إعدادات Play Store (${playConfig.packageName} / ${playConfig.versionName})`,
      hotelId,
      ownerUid,
    });

    const refreshedState =
      activeSession && activeSession.role === 'ADMIN' && Date.now() <= activeSession.expiresAt
        ? await buildFullAppState(activeSession)
        : undefined;

    return { playConfig, appState: refreshedState };
  },

  async getAdminFirebaseData(): Promise<AdminFirebaseDataResponse> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const loadOfflineAdminSources = async () => {
      const [cached, arc] = await Promise.all([
        loadProjectedAppState(hotelId),
        loadArchiveSnapshot<ArchiveDoc>(hotelId),
      ]);
      const localPub = {
        hotelEmail: auth.currentUser?.email || '',
      } as HotelPublicDoc;
      const localPriv = {
        licenseActive: cached?.isActivated ?? true,
        licenseExpiryDate: cached?.licenseExpiryDate || '',
      } as HotelPrivateDoc;
      const localRoomDocs: RoomDoc[] = (cached?.rooms || []).map((r) => ({
        ...r,
        ownerUid: auth.currentUser?.uid || '',
      }));
      const localEmpDocs: EmployeeDoc[] = (cached?.employees || []).map((e) => ({
        id: e.id || e.name,
        name: e.name,
        passwordHash: '',
        salary: Number(e.salary || 0),
        ownerUid: auth.currentUser?.uid || '',
      }));
      return [localPub, localPriv, localRoomDocs, arc || [], localEmpDocs, [] as AuditLogDoc[]] as const;
    };

    const [pub, priv, roomDocs, archiveDocs, employeeDocs, auditDocs] = isBrowserOffline()
      ? await loadOfflineAdminSources()
      : await Promise.all([
          readHotelPublicDoc(hotelId),
          readHotelPrivateDoc(hotelId),
          readRoomsDocs(hotelId),
          readArchiveDocs(hotelId, true),
          readEmployeesDocs(hotelId),
          readAuditLogsDocs(hotelId),
        ]).catch(async (err) => {
          if (shouldFallbackOffline(err)) return loadOfflineAdminSources();
          throw err;
        });

    const rooms: RoomData[] = roomDocs.map((r) => mapRoomDocToRoomData(r, r.images || []));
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
      if (
        rawCat === 'checkin' ||
        rawCat === 'extend' ||
        rawCat === 'checkout' ||
        rawCat === 'booking' ||
        rawCat === 'license'
      ) {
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

  async getDevStatus(): Promise<{
    configured: boolean;
    envControlled: boolean;
    googleSignedIn: boolean;
    isDeveloper: boolean;
    email: string;
  }> {
    if (!isFirebaseConfigured) {
      return {
        configured: true,
        envControlled: true,
        googleSignedIn: false,
        isDeveloper: false,
        email: '',
      };
    }
    const user = await waitForAuthReady();
    if (!user) {
      return {
        configured: true,
        envControlled: true,
        googleSignedIn: false,
        isDeveloper: false,
        email: '',
      };
    }
    return {
      configured: true,
      envControlled: true,
      googleSignedIn: true,
      isDeveloper: Boolean(user.emailVerified && isSystemDeveloperEmail(user.email)),
      email: user.email || '',
    };
  },

  async checkDeveloperAccess(): Promise<{
    success: boolean;
    hotelId?: string;
    hotelName?: string;
    expiryDate?: string;
    isActive?: boolean;
    playConfig?: PlayStoreConfig;
    message?: string;
  }> {
    await ensureVerifiedDeveloper();
    const hotelId = await requireActiveHotelId();
    const [pub, priv] = await Promise.all([
      readHotelPublicDoc(hotelId),
      readHotelPrivateDoc(hotelId),
    ]);

    const lic = pub
      ? checkLicenseEffective(pub, priv)
      : { expired: !priv.licenseActive, active: priv.licenseActive };

    return {
      success: true,
      hotelId,
      hotelName: pub?.hotelName || '',
      expiryDate: priv.licenseExpiryDate,
      isActive: lic.active,
      playConfig: priv.playConfig,
      message: 'تم التحقق بحساب المطور بنجاح.',
    };
  },

  async setDeveloperExpiry(payload: {
    newExpiryDate: string;
    isActive: boolean;
  }): Promise<{ success: boolean; message: string }> {
    const devUser = await ensureVerifiedDeveloper();
    const hotelId = await requireActiveHotelId();
    const newExpiryDate = payload.newExpiryDate ? cleanDate(payload.newExpiryDate) : '';
    if (payload.newExpiryDate && !newExpiryDate) {
      throw new Error('صيغة التاريخ غير صالحة.');
    }

    const prevPriv = await readHotelPrivateDoc(hotelId);
    const isActive = payload.isActive !== false;
    const isNowExpired =
      !isActive ||
      (Boolean(newExpiryDate) &&
        !Number.isNaN(new Date(`${newExpiryDate}T23:59:59.999`).getTime()) &&
        Date.now() > new Date(`${newExpiryDate}T23:59:59.999`).getTime());

    const logId = generateSafeId('log');
    const prevStateLabel = `${prevPriv.licenseActive ? 'مفعّل' : 'موقوف'} (${prevPriv.licenseExpiryDate || 'مفتوح'})`;
    const nextStateLabel = `${isActive ? 'مفعّل' : 'موقوف'} (${newExpiryDate || 'مفتوح'})`;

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
          ? 'انتهت صلاحية تفعيل النظام. يرجى التواصل مع واتساب النظام (009647701608277) لتجديد الترخيص.'
          : '',
        updatedAt: serverTimestamp(),
      });
      batch.set(
        hotelSubDocRef(hotelId, 'audit_logs', logId),
        buildAuditLogPayload({
          id: logId,
          action: isActive ? 'تحديث/تمديد ترخيص' : 'إيقاف ترخيص',
          category: 'license',
          actorName: devUser.email,
          actorRole: 'ADMIN',
          actorUid: devUser.uid,
          target: hotelId,
          details: `تعديل الترخيص من [${prevStateLabel}] إلى [${nextStateLabel}]`,
          ownerUid: prevPriv.ownerUid,
        })
      );
      await batch.commit();
      if (cachedHotelId === hotelId) {
        cachedLicenseActive = isActive;
        cachedLicenseExpiryDate = newExpiryDate;
      }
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

  async loadMoreArchive(): Promise<{ count: number; hasMore: boolean }> {
    const sess = requireHotelSession();
    const res = await readMoreArchiveDocs(sess.hotelId);
    return { count: res.docs.length, hasMore: res.hasMore };
  },

  async loadMoreExpenses(): Promise<{ items: ExpenseRecord[]; hasMore: boolean }> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const ownerUid = await resolveHotelOwnerUid(hotelId);
    const cached = expensesCache.get(hotelId, ownerUid);
    if (!cached) {
      const docs = await readExpensesDocs(hotelId, true);
      const next = expensesCache.get(hotelId, ownerUid);
      return {
        items: docs.map((x) => ({
          id: x.id,
          category: x.category,
          amount: Number(x.amount || 0),
          expenseDate: x.expenseDate,
          note: x.note || '',
          recordedBy: x.recordedBy || '',
          voucherId: x.voucherId || '',
        })),
        hasMore: Boolean(next?.hasMore),
      };
    }
    if (!cached.hasMore || !cached.lastDoc) {
      return {
        items: cached.items.map((x) => ({
          id: x.id,
          category: x.category,
          amount: Number(x.amount || 0),
          expenseDate: x.expenseDate,
          note: x.note || '',
          recordedBy: x.recordedBy || '',
          voucherId: x.voucherId || '',
        })),
        hasMore: false,
      };
    }
    const page = await fetchOrderedPage<ExpenseDoc>(
      hotelColRef(hotelId, 'expenses'),
      'expenses_expenseDate',
      {
        ownerUid,
        orderField: 'expenseDate',
        orderDirection: 'desc',
        pageSize: DEFAULT_FINANCIAL_PAGE_SIZE,
        cursor: cached.lastDoc,
      }
    );
    expensesCache.append(hotelId, ownerUid, page.items, page.lastDoc, page.hasMore);
    const updated = expensesCache.get(hotelId, ownerUid);
    return {
      items: (updated?.items || []).map((x) => ({
        id: x.id,
        category: x.category,
        amount: Number(x.amount || 0),
        expenseDate: x.expenseDate,
        note: x.note || '',
        recordedBy: x.recordedBy || '',
        voucherId: x.voucherId || '',
      })),
      hasMore: page.hasMore,
    };
  },

  async loadMoreHrEntries(): Promise<{ items: HrEntry[]; hasMore: boolean }> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const ownerUid = await resolveHotelOwnerUid(hotelId);
    const cached = hrEntriesCache.get(hotelId, ownerUid);
    if (!cached || !cached.hasMore || !cached.lastDoc) {
      const docs = cached?.items || (await readHrEntriesDocs(hotelId, true));
      return {
        items: docs.map((h) => ({
          id: h.id,
          employeeName: h.employeeName,
          kind: h.kind,
          amount: Number(h.amount || 0),
          leaveDays: Number(h.leaveDays || 0),
          fromDate: h.fromDate || '',
          toDate: h.toDate || '',
          entryDate: h.entryDate,
          note: h.note || '',
        })),
        hasMore: false,
      };
    }
    const page = await fetchOrderedPage<HrEntryDoc>(
      hotelColRef(hotelId, 'hr_entries'),
      'hr_entries_entryDate',
      {
        ownerUid,
        orderField: 'entryDate',
        orderDirection: 'desc',
        pageSize: DEFAULT_FINANCIAL_PAGE_SIZE,
        cursor: cached.lastDoc,
      }
    );
    hrEntriesCache.append(hotelId, ownerUid, page.items, page.lastDoc, page.hasMore);
    const updated = hrEntriesCache.get(hotelId, ownerUid);
    return {
      items: (updated?.items || []).map((h) => ({
        id: h.id,
        employeeName: h.employeeName,
        kind: h.kind,
        amount: Number(h.amount || 0),
        leaveDays: Number(h.leaveDays || 0),
        fromDate: h.fromDate || '',
        toDate: h.toDate || '',
        entryDate: h.entryDate,
        note: h.note || '',
      })),
      hasMore: page.hasMore,
    };
  },

  async loadMoreVouchers(): Promise<{ items: VoucherRecord[]; hasMore: boolean }> {
    const sess = requireAdminSession();
    const hotelId = sess.hotelId;
    const ownerUid = await resolveHotelOwnerUid(hotelId);
    const cached = vouchersCache.get(hotelId, ownerUid);
    if (!cached || !cached.hasMore || !cached.lastDoc) {
      const docs = cached?.items || (await readVouchersDocs(hotelId, true));
      return {
        items: docs.map((v) => ({
          id: v.id,
          voucherNumber: v.voucherNumber,
          partyName: v.partyName,
          category: v.category,
          amount: Number(v.amount || 0),
          voucherDate: v.voucherDate,
          note: v.note || '',
          recordedBy: v.recordedBy || '',
          linkedExpenseId: v.linkedExpenseId || '',
        })),
        hasMore: false,
      };
    }
    const page = await fetchOrderedPage<VoucherDoc>(
      hotelColRef(hotelId, 'vouchers'),
      'vouchers_voucherDate',
      {
        ownerUid,
        orderField: 'voucherDate',
        orderDirection: 'desc',
        pageSize: DEFAULT_FINANCIAL_PAGE_SIZE,
        cursor: cached.lastDoc,
      }
    );
    vouchersCache.append(hotelId, ownerUid, page.items, page.lastDoc, page.hasMore);
    const updated = vouchersCache.get(hotelId, ownerUid);
    return {
      items: (updated?.items || []).map((v) => ({
        id: v.id,
        voucherNumber: v.voucherNumber,
        partyName: v.partyName,
        category: v.category,
        amount: Number(v.amount || 0),
        voucherDate: v.voucherDate,
        note: v.note || '',
        recordedBy: v.recordedBy || '',
        linkedExpenseId: v.linkedExpenseId || '',
      })),
      hasMore: page.hasMore,
    };
  },

  getPaginationStatus(): {
    archiveHasMore: boolean;
    expensesHasMore: boolean;
    hrEntriesHasMore: boolean;
    vouchersHasMore: boolean;
  } {
    const hotelId = cachedHotelId;
    const ownerUid = cachedOwnerUid;
    return {
      archiveHasMore: Boolean(
        cachedArchiveState &&
          cachedArchiveState.hotelId === hotelId &&
          cachedArchiveState.ownerUid === ownerUid &&
          cachedArchiveState.hasMore
      ),
      expensesHasMore: Boolean(expensesCache.get(hotelId, ownerUid)?.hasMore),
      hrEntriesHasMore: Boolean(hrEntriesCache.get(hotelId, ownerUid)?.hasMore),
      vouchersHasMore: Boolean(vouchersCache.get(hotelId, ownerUid)?.hasMore),
    };
  },

  subscribePublicState(opts: {
    hotelId: string;
    onState: (state: PublicStateResponse) => void;
    onExpired?: (message: string) => void;
    onError?: (err: unknown) => void;
  }): Unsubscribe {
    const hotelId = String(opts.hotelId || '').trim();
    if (!isFirebaseConfigured || !hotelId) {
      return () => undefined;
    }

    let disposed = false;
    let buildSeq = 0;
    let emitTimer: ReturnType<typeof setTimeout> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;
    let pubDoc: HotelPublicDoc | null = null;
    let publicRoomDocs: Array<PublicRoomData & { rowIndex?: number }> = [];
    let hasPub = false;
    let hasRooms = false;
    let unsubPub: Unsubscribe | null = null;
    let unsubRooms: Unsubscribe | null = null;

    const clearTimers = () => {
      if (emitTimer) {
        clearTimeout(emitTimer);
        emitTimer = null;
      }
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const emitNow = async (fromCache: boolean) => {
      if (disposed || !pubDoc || !pubDoc.isSetup) return;
      const seq = ++buildSeq;
      try {
        const lic = checkLicenseEffective(pubDoc, null);
        const brand = await buildResolvedBrand(pubDoc, hotelId);
        if (disposed || seq !== buildSeq) return;

        if (lic.expired) {
          opts.onExpired?.(
            lic.message ||
              'انتهت صلاحية تفعيل النظام. يرجى التواصل مع واتساب النظام (009647701608277) لتجديد الترخيص.'
          );
          opts.onState({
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
          });
          return;
        }

        const sorted = [...publicRoomDocs].sort(
          (a, b) =>
            compareRoomNumbers(a.number, b.number) ||
            Number(a.rowIndex || 0) - Number(b.rowIndex || 0)
        );
        const rooms: PublicRoomData[] = await Promise.all(
          sorted.map(async (r) => ({
            id: r.id,
            number: r.number,
            type: r.type,
            beds: r.beds,
            floor: String(r.floor || '').trim().slice(0, 20),
            status: 'متاحة' as const,
            hasBooking: Boolean(r.hasBooking),
            images: await resolveMediaList(r.images || [], hotelId),
          }))
        );
        if (disposed || seq !== buildSeq) return;

        const nextPub: PublicStateResponse = {
          isSetup: true,
          needsAuth: false,
          hotelId,
          isActivated: lic.active,
          ...brand,
          carouselTexts: pubDoc.carouselTexts || [],
          employees: (pubDoc.employeeNames || []).map((name) => ({ name })),
          rooms,
          appWebUrl: buildHotelWebUrl(hotelId),
        };
        if (!isBrowserOffline() && !fromCache) {
          void cacheHotelPublicState(hotelId, nextPub);
        }
        opts.onState(nextPub);
      } catch (err) {
        if (!disposed) opts.onError?.(err);
      }
    };

    const scheduleEmit = (fromCache: boolean) => {
      if (disposed || !hasPub || !hasRooms) return;
      if (emitTimer) clearTimeout(emitTimer);
      emitTimer = setTimeout(() => {
        emitTimer = null;
        void emitNow(fromCache);
      }, 120);
    };

    const detachAll = () => {
      if (unsubPub) {
        unsubPub();
        unsubPub = null;
      }
      if (unsubRooms) {
        unsubRooms();
        unsubRooms = null;
      }
    };

    const scheduleRetry = (err: unknown) => {
      opts.onError?.(err);
      if (disposed || isNonRetryableListenerError(err) || retryTimer) return;
      const delay = Math.min(30000, 2000 * Math.pow(2, retryAttempt));
      retryAttempt = Math.min(retryAttempt + 1, 4);
      retryTimer = setTimeout(() => {
        retryTimer = null;
        attachAll();
      }, delay);
    };

    const attachAll = () => {
      if (disposed) return;
      detachAll();
      unsubPub = onSnapshot(
        hotelPublicRef(hotelId),
        (snap) => {
          if (disposed) return;
          retryAttempt = 0;
          hasPub = true;
          if (!snap.exists()) {
            pubDoc = null;
            return;
          }
          pubDoc = snap.data() as HotelPublicDoc;
          if (pubDoc.isSetup && pubDoc.ownerUid) {
            cachedHotelId = hotelId;
            cachedOwnerUid = pubDoc.ownerUid;
          }
          if (checkLicenseEffective(pubDoc, null).expired) {
            void emitNow(snap.metadata.fromCache);
            return;
          }
          scheduleEmit(snap.metadata.fromCache);
        },
        (err) => {
          if (!disposed) scheduleRetry(err);
        }
      );

      unsubRooms = onSnapshot(
        query(
          hotelColRef(hotelId, 'public_rooms'),
          where('isAvailable', '==', true),
          limit(200)
        ),
        (snap) => {
          if (disposed) return;
          retryAttempt = 0;
          hasRooms = true;
          publicRoomDocs = snap.docs.map(
            (d) => d.data() as PublicRoomData & { rowIndex?: number }
          );
          scheduleEmit(snap.metadata.fromCache);
        },
        (err) => {
          if (!disposed) scheduleRetry(err);
        }
      );
    };

    const handleResume = () => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!unsubPub || !unsubRooms) {
        retryAttempt = 0;
        attachAll();
      }
    };

    attachAll();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleResume);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleResume);
    }

    return () => {
      disposed = true;
      clearTimers();
      detachAll();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleResume);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleResume);
      }
    };
  },

  subscribeHotelState(opts: {
    includeAdminCollections?: boolean;
    onState: (state: AppStateResponse, meta: { archiveChanged: boolean }) => void;
    onExpired?: (message: string) => void;
    onError?: (err: unknown) => void;
  }): Unsubscribe {
    if (!isFirebaseConfigured) return () => undefined;
    const sess = activeSession;
    if (!sess) return () => undefined;

    const hotelId = sess.hotelId;
    const isAdmin = sess.role === 'ADMIN';
    const wantAdminCols = isAdmin && opts.includeAdminCollections !== false;

    let disposed = false;
    let buildSeq = 0;
    let emitTimer: ReturnType<typeof setTimeout> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;
    let archiveDirty = false;
    let ownerUid = cachedHotelId === hotelId ? cachedOwnerUid : '';
    let subsAttachedForOwner = '';

    let pubDoc: HotelPublicDoc | null = null;
    let privDoc: HotelPrivateDoc | null = null;
    let empDocs: EmployeeDoc[] = [];
    let roomDocs: RoomDoc[] = [];
    let archiveDocs: ArchiveDoc[] = [];
    let expenseDocs: ExpenseDoc[] = [];
    let hrDocs: HrEntryDoc[] = [];
    let voucherDocs: VoucherDoc[] = [];

    const ready = {
      pub: false,
      priv: false,
      emp: false,
      rooms: false,
      archive: false,
      expenses: false,
      hr: false,
      vouchers: false,
    };

    const unsubs: Record<string, Unsubscribe | null> = {
      pub: null,
      priv: null,
      emp: null,
      rooms: null,
      archive: null,
      expenses: null,
      hr: null,
      vouchers: null,
    };

    const clearTimers = () => {
      if (emitTimer) {
        clearTimeout(emitTimer);
        emitTimer = null;
      }
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const detachKey = (key: string) => {
      const fn = unsubs[key];
      if (fn) {
        fn();
        unsubs[key] = null;
      }
    };

    const detachCollectionSubs = () => {
      detachKey('emp');
      detachKey('rooms');
      detachKey('archive');
      detachKey('expenses');
      detachKey('hr');
      detachKey('vouchers');
      subsAttachedForOwner = '';
    };

    const detachAll = () => {
      detachKey('pub');
      detachKey('priv');
      detachCollectionSubs();
    };

    const canLoadAdminCols = (resolvedOwner: string) =>
      wantAdminCols &&
      Boolean(auth.currentUser?.emailVerified && auth.currentUser.uid === resolvedOwner);

    const hasRequiredReady = () => {
      if (!ready.pub || !ready.priv || !ready.rooms || !ready.emp || !ready.archive) return false;
      if (canLoadAdminCols(ownerUid)) {
        return ready.expenses && ready.hr && ready.vouchers;
      }
      return true;
    };

    const emitNow = async (fromCache: boolean) => {
      if (disposed || !pubDoc || !privDoc || !pubDoc.isSetup) return;
      const seq = ++buildSeq;
      const emitArchiveChanged = archiveDirty;
      archiveDirty = false;
      try {
        const nextState = await composeAppStateFromDocs({
          sess,
          hotelId,
          pub: pubDoc,
          priv: privDoc,
          empDocs,
          roomDocs,
          archiveDocs,
          expenseDocs,
          hrDocs,
          voucherDocs,
          fromCache,
          syncLicenseIfNeeded: false,
        });
        if (disposed || seq !== buildSeq) return;
        if (nextState.isExpired) {
          opts.onExpired?.(
            nextState.message ||
              'انتهت صلاحية تفعيل النظام. يرجى التواصل مع واتساب النظام (009647701608277) لتجديد الترخيص.'
          );
        }
        opts.onState(nextState, { archiveChanged: emitArchiveChanged });
      } catch (err) {
        if (!disposed) opts.onError?.(err);
      }
    };

    const scheduleEmit = (fromCache: boolean, immediate = false) => {
      if (disposed || !pubDoc || !privDoc) return;
      const lic = checkLicenseEffective(pubDoc, privDoc);
      if (lic.expired) {
        if (emitTimer) {
          clearTimeout(emitTimer);
          emitTimer = null;
        }
        void emitNow(fromCache);
        return;
      }
      if (!hasRequiredReady()) return;
      if (emitTimer) clearTimeout(emitTimer);
      emitTimer = setTimeout(
        () => {
          emitTimer = null;
          void emitNow(fromCache);
        },
        immediate ? 0 : 120
      );
    };

    const handleSubError = (key: string, err: unknown) => {
      if (disposed) return;
      detachKey(key);
      opts.onError?.(err);
      if (isNonRetryableListenerError(err)) {
        // Mark optional/admin subcollection ready so core dashboard stays live
        if (key === 'expenses' || key === 'hr' || key === 'vouchers') {
          ready[key] = true;
          scheduleEmit(false);
        }
        return;
      }
      if (retryTimer) return;
      const delay = Math.min(30000, 2000 * Math.pow(2, retryAttempt));
      retryAttempt = Math.min(retryAttempt + 1, 4);
      retryTimer = setTimeout(() => {
        retryTimer = null;
        attachConfigListeners();
        if (ownerUid) attachCollectionListeners(ownerUid);
      }, delay);
    };

    const attachCollectionListeners = (resolvedOwner: string) => {
      if (disposed || !resolvedOwner) return;
      if (subsAttachedForOwner === resolvedOwner) {
        // Re-attach only dropped listeners after reconnect
      } else {
        detachCollectionSubs();
        subsAttachedForOwner = resolvedOwner;
      }

      if (!unsubs.emp) {
        unsubs.emp = onSnapshot(
          query(
            hotelColRef(hotelId, 'employees'),
            where('ownerUid', '==', resolvedOwner),
            limit(100)
          ),
          (snap) => {
            if (disposed) return;
            retryAttempt = 0;
            empDocs = snap.docs.map((d) => d.data() as EmployeeDoc);
            ready.emp = true;
            scheduleEmit(snap.metadata.fromCache);
          },
          (err) => handleSubError('emp', err)
        );
      }

      if (!unsubs.rooms) {
        unsubs.rooms = subscribeOrderedCollection<RoomDoc>(
          hotelColRef(hotelId, 'rooms'),
          'rooms_rowIndex',
          {
            ownerUid: resolvedOwner,
            orderField: 'rowIndex',
            orderDirection: 'asc',
            pageSize: 300,
            sortFallback: (a, b) => Number(a.rowIndex || 0) - Number(b.rowIndex || 0),
            onData: (items, _lastDoc, _hasMore, fromCache) => {
              if (disposed) return;
              retryAttempt = 0;
              roomDocs = items;
              ready.rooms = true;
              scheduleEmit(fromCache);
            },
            onError: (err) => handleSubError('rooms', err),
          }
        );
      }

      if (!unsubs.archive) {
        unsubs.archive = subscribeOrderedCollection<ArchiveDoc>(
          hotelColRef(hotelId, 'archive'),
          'archive_createdAt',
          {
            ownerUid: resolvedOwner,
            orderField: 'createdAt',
            orderDirection: 'desc',
            pageSize: DEFAULT_ARCHIVE_PAGE_SIZE,
            sortFallback: (a, b) => {
              const diff = tsMillis(b.createdAt) - tsMillis(a.createdAt);
              if (diff !== 0) return diff;
              return String(b.checkoutDay || '').localeCompare(String(a.checkoutDay || ''));
            },
            onData: (items, lastDoc, hasMore, fromCache) => {
              if (disposed) return;
              retryAttempt = 0;
              archiveDocs = items;
              cachedArchiveState = {
                hotelId,
                ownerUid: resolvedOwner,
                fetchedAt: Date.now(),
                docs: items,
                lastDoc,
                hasMore,
              };
              if (!fromCache && !isBrowserOffline()) {
                void saveArchiveSnapshot(hotelId, items);
              }
              if (ready.archive) archiveDirty = true;
              ready.archive = true;
              scheduleEmit(fromCache);
            },
            onError: (err) => handleSubError('archive', err),
          }
        );
      }

      if (canLoadAdminCols(resolvedOwner)) {
        if (!unsubs.expenses) {
          unsubs.expenses = subscribeOrderedCollection<ExpenseDoc>(
            hotelColRef(hotelId, 'expenses'),
            'expenses_expenseDate',
            {
              ownerUid: resolvedOwner,
              orderField: 'expenseDate',
              orderDirection: 'desc',
              pageSize: DEFAULT_FINANCIAL_PAGE_SIZE,
              sortFallback: (a, b) =>
                String(b.expenseDate || '').localeCompare(String(a.expenseDate || '')),
              onData: (items, lastDoc, hasMore, fromCache) => {
                if (disposed) return;
                retryAttempt = 0;
                expenseDocs = items;
                expensesCache.set(hotelId, resolvedOwner, items, lastDoc, hasMore);
                if (ready.expenses) archiveDirty = true;
                ready.expenses = true;
                scheduleEmit(fromCache);
              },
              onError: (err) => handleSubError('expenses', err),
            }
          );
        }

        if (!unsubs.hr) {
          unsubs.hr = subscribeOrderedCollection<HrEntryDoc>(
            hotelColRef(hotelId, 'hr_entries'),
            'hr_entries_entryDate',
            {
              ownerUid: resolvedOwner,
              orderField: 'entryDate',
              orderDirection: 'desc',
              pageSize: DEFAULT_FINANCIAL_PAGE_SIZE,
              sortFallback: (a, b) =>
                String(b.entryDate || '').localeCompare(String(a.entryDate || '')),
              onData: (items, lastDoc, hasMore, fromCache) => {
                if (disposed) return;
                retryAttempt = 0;
                hrDocs = items;
                hrEntriesCache.set(hotelId, resolvedOwner, items, lastDoc, hasMore);
                ready.hr = true;
                scheduleEmit(fromCache);
              },
              onError: (err) => handleSubError('hr', err),
            }
          );
        }

        if (!unsubs.vouchers) {
          unsubs.vouchers = subscribeOrderedCollection<VoucherDoc>(
            hotelColRef(hotelId, 'vouchers'),
            'vouchers_voucherDate',
            {
              ownerUid: resolvedOwner,
              orderField: 'voucherDate',
              orderDirection: 'desc',
              pageSize: DEFAULT_FINANCIAL_PAGE_SIZE,
              sortFallback: (a, b) => {
                const dateDiff = String(b.voucherDate || '').localeCompare(String(a.voucherDate || ''));
                if (dateDiff !== 0) return dateDiff;
                return String(b.voucherNumber || '').localeCompare(String(a.voucherNumber || ''));
              },
              onData: (items, lastDoc, hasMore, fromCache) => {
                if (disposed) return;
                retryAttempt = 0;
                voucherDocs = items;
                vouchersCache.set(hotelId, resolvedOwner, items, lastDoc, hasMore);
                ready.vouchers = true;
                scheduleEmit(fromCache);
              },
              onError: (err) => handleSubError('vouchers', err),
            }
          );
        }
      } else {
        ready.expenses = true;
        ready.hr = true;
        ready.vouchers = true;
      }
    };

    const attachConfigListeners = () => {
      if (disposed) return;
      if (!unsubs.pub) {
        unsubs.pub = onSnapshot(
          hotelPublicRef(hotelId),
          (snap) => {
            if (disposed) return;
            retryAttempt = 0;
            ready.pub = true;
            if (!snap.exists()) {
              pubDoc = null;
              return;
            }
            pubDoc = snap.data() as HotelPublicDoc;
            if (pubDoc.isSetup && pubDoc.ownerUid) {
              ownerUid = pubDoc.ownerUid;
              cachedHotelId = hotelId;
              cachedOwnerUid = pubDoc.ownerUid;
              attachCollectionListeners(ownerUid);
            }
            scheduleEmit(snap.metadata.fromCache);
          },
          (err) => handleSubError('pub', err)
        );
      }

      if (!unsubs.priv) {
        unsubs.priv = onSnapshot(
          hotelPrivateRef(hotelId),
          (snap) => {
            if (disposed) return;
            retryAttempt = 0;
            ready.priv = true;
            if (!snap.exists()) {
              privDoc = null;
              return;
            }
            privDoc = snap.data() as HotelPrivateDoc;
            cachedLicenseActive = privDoc.licenseActive ?? true;
            cachedLicenseExpiryDate = privDoc.licenseExpiryDate || '';
            scheduleEmit(snap.metadata.fromCache);
          },
          (err) => handleSubError('priv', err)
        );
      }
    };

    const handleResume = () => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      retryAttempt = 0;
      attachConfigListeners();
      if (ownerUid) attachCollectionListeners(ownerUid);
    };

    attachConfigListeners();
    if (ownerUid) {
      attachCollectionListeners(ownerUid);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleResume);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleResume);
    }

    return () => {
      disposed = true;
      clearTimers();
      detachAll();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleResume);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleResume);
      }
    };
  },

  subscribeAuditLogs(opts: {
    onLogs: (logs: AuditLogRecord[]) => void;
    onError?: (err: unknown) => void;
  }): Unsubscribe {
    if (!isFirebaseConfigured) return () => undefined;
    const sess = activeSession;
    if (!sess || sess.role !== 'ADMIN') return () => undefined;

    const hotelId = sess.hotelId;
    let disposed = false;
    let unsub: Unsubscribe | null = null;

    void resolveHotelOwnerUid(hotelId)
      .then((ownerUid) => {
        if (disposed) return;
        if (!auth.currentUser?.emailVerified || auth.currentUser.uid !== ownerUid) return;
        unsub = subscribeOrderedCollection<AuditLogDoc>(
          hotelColRef(hotelId, 'audit_logs'),
          'audit_logs_createdAt',
          {
            ownerUid,
            orderField: 'createdAt',
            orderDirection: 'desc',
            pageSize: DEFAULT_AUDIT_PAGE_SIZE,
            sortFallback: (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt),
            onData: (items, lastDoc, hasMore) => {
              if (disposed) return;
              auditLogsCache.set(hotelId, ownerUid, items, lastDoc, hasMore);
              opts.onLogs(mapAuditLogDocs(items));
            },
            onError: (err) => {
              if (!disposed) opts.onError?.(err);
            },
          }
        );
      })
      .catch((err) => {
        if (!disposed) opts.onError?.(err);
      });

    return () => {
      disposed = true;
      if (unsub) {
        unsub();
        unsub = null;
      }
    };
  },
};

export { PAY_METHODS, ROOM_TYPES };

/* ==================== Offline-First Replay Engine Registration ==================== */

async function uploadOfflineMediaRecord(rec: OfflineMediaRecord): Promise<string> {
  const dataUrl = String(rec.dataUrl || '').trim();
  if (dataUrl.length < 22 || dataUrl.length > 400000 || !RASTER_IMAGE_DATA_URL_RE.test(dataUrl)) {
    throw new Error('صيغة الصورة غير مدعومة أو حجمها يتجاوز الحد المسموح.');
  }
  const hotelId = rec.hotelId;
  const ownerUid = await resolveHotelOwnerUid(hotelId);
  const mediaId = rec.id.startsWith('local-media:') ? rec.id.slice('local-media:'.length) : generateSafeId('med');
  await setDoc(hotelSubDocRef(hotelId, 'hotel_media', mediaId), {
    id: mediaId,
    scope: rec.scope,
    dataUrl,
    ownerUid,
    createdAt: serverTimestamp(),
  });
  setMediaCacheEntry(`${hotelId}::${mediaId}`, dataUrl);
  return `media:${mediaId}`;
}

async function executeQueuedHotelOp(
  op: OfflineOperation,
  mediaRefMap?: Record<string, string>
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('SESSION_EXPIRED');
  }
  if (isCachedLicenseExpired()) {
    throw new Error('انتهت صلاحية تفعيل النظام. يرجى التواصل مع واتساب النظام (009647701608277) لتجديد الترخيص.');
  }

  const hotelId = op.hotelId;
  const p = op.payload || {};
  const ownerUid = await resolveHotelOwnerUid(hotelId);

  const loadRoomMapForRows = async (
    tx: Parameters<Parameters<typeof runTransaction>[1]>[0],
    rowIndices: number[],
    fallbackRoomNumber?: string
  ): Promise<{ map: Record<number, RoomConflictSnapshot | undefined>; docs: Record<number, RoomDoc> }> => {
    const roomsList = await readRoomsDocs(hotelId);
    const map: Record<number, RoomConflictSnapshot | undefined> = {};
    const docs: Record<number, RoomDoc> = {};
    const targetNum = String(fallbackRoomNumber || '').trim().toLowerCase();
    for (const ri of rowIndices) {
      let found = roomsList.find((r) => r.rowIndex === ri);
      if (!found && targetNum) {
        found = roomsList.find((r) => String(r.number || '').trim().toLowerCase() === targetNum);
      }
      if (!found && rowIndices.length === 1 && String(op.target || '').startsWith('غرفة ')) {
        const extracted = String(op.target).replace(/^غرفة\s+/, '').trim().toLowerCase();
        if (extracted && !extracted.startsWith('#')) {
          found = roomsList.find((r) => String(r.number || '').trim().toLowerCase() === extracted);
        }
      }
      if (!found) continue;
      const snap = await tx.get(hotelSubDocRef(hotelId, 'rooms', found.id));
      if (!snap.exists()) continue;
      const data = snap.data() as RoomDoc;
      docs[ri] = data;
      map[ri] = makeRoomConflictSnapshot(data);
    }
    return { map, docs };
  };

  switch (op.type) {
    case 'setRoomCleaningDone': {
      const rowIndex = Number(p.rowIndex);
      await runTransaction(db, async (tx) => {
        const { map, docs } = await loadRoomMapForRows(tx, [rowIndex]);
        const conflict = detectRoomMutationConflict(op, map);
        if (conflict.conflict) throw new SyncConflictError(conflict.reason, conflict.serverSnapshot);
        const room = docs[rowIndex];
        tx.update(hotelSubDocRef(hotelId, 'rooms', room.id), {
          status: 'متاحة',
          updatedAt: serverTimestamp(),
        });
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', room.id), {
          status: 'متاحة',
          isAvailable: true,
          updatedAt: serverTimestamp(),
        });
      });
      return;
    }

    case 'setRoomMaintenance': {
      const rowIndex = Number(p.rowIndex);
      const nextStatus: RoomStatus = p.underMaintenance ? 'تحت الصيانة' : 'متاحة';
      await runTransaction(db, async (tx) => {
        const { map, docs } = await loadRoomMapForRows(tx, [rowIndex]);
        const conflict = detectRoomMutationConflict(op, map);
        if (conflict.conflict) throw new SyncConflictError(conflict.reason, conflict.serverSnapshot);
        const room = docs[rowIndex];
        tx.update(hotelSubDocRef(hotelId, 'rooms', room.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', room.id), {
          status: nextStatus,
          isAvailable: nextStatus === 'متاحة',
          updatedAt: serverTimestamp(),
        });
      });
      return;
    }

    case 'saveAdvanceReservation': {
      const rowIndex = Number(p.rowIndex);
      await runTransaction(db, async (tx) => {
        const { map, docs } = await loadRoomMapForRows(tx, [rowIndex]);
        const conflict = detectRoomMutationConflict(op, map);
        if (conflict.conflict) throw new SyncConflictError(conflict.reason, conflict.serverSnapshot);
        const room = docs[rowIndex];
        tx.update(hotelSubDocRef(hotelId, 'rooms', room.id), {
          hasBooking: true,
          bookingStatus: 'محجوزة',
          bookingFrom: cleanDate(p.bookingFrom),
          bookingTo: cleanDate(p.bookingTo),
          bookingCustomer: cleanText(p.bookingCustomer, 120),
          bookingPhone: cleanPhone(p.bookingPhone),
          bookingPrice: String(cleanNum(p.bookingPrice)),
          bookingPayment: cleanPayMethod(p.bookingPayment, 'FIB'),
          bookingDeposit: String(cleanNum(p.bookingDeposit)),
          bookingBy: cleanText(p.bookingBy || `${op.actorName} (${formatTimestamp()})`, 200),
          updatedAt: serverTimestamp(),
        });
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', room.id), {
          hasBooking: true,
          updatedAt: serverTimestamp(),
        });
      });
      return;
    }

    case 'cancelAdvanceReservation': {
      const rowIndex = Number(p.rowIndex);
      await runTransaction(db, async (tx) => {
        const { map, docs } = await loadRoomMapForRows(tx, [rowIndex]);
        const conflict = detectRoomMutationConflict(op, map);
        if (conflict.conflict) throw new SyncConflictError(conflict.reason, conflict.serverSnapshot);
        const room = docs[rowIndex];
        tx.update(hotelSubDocRef(hotelId, 'rooms', room.id), {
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
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', room.id), {
          hasBooking: false,
          updatedAt: serverTimestamp(),
        });
      });
      return;
    }

    case 'saveRoomBooking': {
      const rowIndex = Number(p.rowIndex);
      await runTransaction(db, async (tx) => {
        const { map, docs } = await loadRoomMapForRows(tx, [rowIndex]);
        const conflict = detectRoomMutationConflict(op, map);
        if (conflict.conflict) throw new SyncConflictError(conflict.reason, conflict.serverSnapshot);
        const room = docs[rowIndex];
        const nextRoom: RoomDoc = {
          ...room,
          status: 'مشغولة',
          fromDate: cleanDate(p.fromDate),
          toDate: cleanDate(p.toDate),
          guestName: cleanText(p.guestName, 120),
          companyName: cleanText(p.companyName, 120),
          phone: cleanPhone(p.phone),
          nights: String(p.nights || ''),
          guestsCount: String(p.guestsCount || '1'),
          groupPersonPrice: String(p.groupPersonPrice || ''),
          price: String(p.price || ''),
          discountPercent: '',
          discountAmount: String(p.discountAmount || ''),
          totalAmount: String(p.totalAmount || ''),
          paidAmount: String(p.paidAmount || ''),
          remainingAmount: String(p.remainingAmount || ''),
          notes: cleanText(p.notes, 600),
          paymentMethod: cleanPayMethod(p.paymentMethod, 'نقدي'),
          lastModifiedBy: cleanText(p.lastModifiedBy || `${op.actorName} (مزامنة ${formatTimestamp()})`, 500),
          ...(p.clearReservation
            ? {
                hasBooking: false,
                bookingStatus: '',
                bookingFrom: '',
                bookingTo: '',
                bookingCustomer: '',
                bookingPhone: '',
                bookingPrice: '',
                bookingBy: '',
                bookingPayment: 'FIB' as PaymentMethod,
                bookingDeposit: '',
              }
            : {}),
        };
        tx.update(hotelSubDocRef(hotelId, 'rooms', room.id), buildStaffRoomUpdateFields(nextRoom));
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', room.id), {
          status: 'مشغولة',
          isAvailable: false,
          hasBooking: nextRoom.hasBooking,
          updatedAt: serverTimestamp(),
        });
      });
      return;
    }

    case 'transferRoomReservation': {
      const fromRow = Number(p.fromRowIndex);
      const toRow = Number(p.toRowIndex);
      await runTransaction(db, async (tx) => {
        const { map, docs } = await loadRoomMapForRows(tx, [fromRow, toRow]);
        const conflict = detectRoomMutationConflict(op, map);
        if (conflict.conflict) throw new SyncConflictError(conflict.reason, conflict.serverSnapshot);
        const src = docs[fromRow];
        const dst = docs[toRow];
        tx.update(hotelSubDocRef(hotelId, 'rooms', dst.id), {
          hasBooking: true,
          bookingStatus: 'محجوزة',
          bookingFrom: src.bookingFrom,
          bookingTo: src.bookingTo,
          bookingCustomer: src.bookingCustomer,
          bookingPhone: src.bookingPhone,
          bookingPrice: src.bookingPrice,
          bookingDeposit: src.bookingDeposit,
          bookingPayment: src.bookingPayment,
          bookingBy: cleanText(`${op.actorName} (نقل حجز متزامن ${formatTimestamp()})`, 200),
          updatedAt: serverTimestamp(),
        });
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', dst.id), {
          hasBooking: true,
          updatedAt: serverTimestamp(),
        });
        tx.update(hotelSubDocRef(hotelId, 'rooms', src.id), {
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
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', src.id), {
          hasBooking: false,
          updatedAt: serverTimestamp(),
        });
      });
      return;
    }

    case 'transferOccupiedGuest': {
      const fromRow = Number(p.fromRowIndex);
      const toRow = Number(p.toRowIndex);
      await runTransaction(db, async (tx) => {
        const { map, docs } = await loadRoomMapForRows(tx, [fromRow, toRow]);
        const conflict = detectRoomMutationConflict(op, map);
        if (conflict.conflict) throw new SyncConflictError(conflict.reason, conflict.serverSnapshot);
        const src = docs[fromRow];
        const dst = docs[toRow];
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
          lastModifiedBy: src.lastModifiedBy,
        };
        const srcCleared = emptyCleaningRoomFields(src);
        tx.update(hotelSubDocRef(hotelId, 'rooms', dst.id), buildStaffRoomUpdateFields(dstUpdated));
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', dst.id), {
          status: 'مشغولة',
          isAvailable: false,
          updatedAt: serverTimestamp(),
        });
        tx.update(hotelSubDocRef(hotelId, 'rooms', src.id), buildStaffRoomUpdateFields(srcCleared));
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', src.id), {
          status: 'تحت التنظيف',
          isAvailable: false,
          updatedAt: serverTimestamp(),
        });
      });
      return;
    }

    case 'settleAndCheckoutRoom': {
      const rowIndex = Number(p.rowIndex);
      const archiveId = String(p.archiveId || op.idempotencyKey);
      await runTransaction(db, async (tx) => {
        // Idempotency guard: if this archive record already exists, replay already succeeded
        const existingArc = await tx.get(hotelSubDocRef(hotelId, 'archive', archiveId));
        if (existingArc.exists()) return;

        const { map, docs } = await loadRoomMapForRows(tx, [rowIndex]);
        const conflict = detectRoomMutationConflict(op, map);
        if (conflict.conflict) throw new SyncConflictError(conflict.reason, conflict.serverSnapshot);

        const freshRoom = docs[rowIndex];
        const company = String(freshRoom.companyName || '').trim();
        const calcNights = calcNightsBetweenDates(freshRoom.fromDate, freshRoom.toDate);
        const nightsNum = calcNights > 0 ? calcNights : Math.max(0, Math.round(Number(freshRoom.nights) || 0));
        const guestsNum = Math.max(1, Math.round(Number(freshRoom.guestsCount) || 1));
        const safeLatePenalty = clampArchiveMoney(Math.max(0, Math.round(Number(p.latePenalty || 0))));
        const safeFines = clampArchiveMoney(Math.max(0, Math.round(Number(p.fines || 0))));
        const replayPenaltyParts: string[] = [];
        if (safeLatePenalty > 0) replayPenaltyParts.push(`غرامة تأخيرية: ${safeLatePenalty.toLocaleString()}`);
        if (safeFines > 0) replayPenaltyParts.push(`غرامات: ${safeFines.toLocaleString()}`);
        const replayPenaltyNote = replayPenaltyParts.length > 0 ? ` [${replayPenaltyParts.join(' | ')}]` : '';
        const computedTotal = Number(p.totalAmount || freshRoom.totalAmount || 0) + safeLatePenalty + safeFines;
        const safeComputedTotal = clampArchiveMoney(computedTotal);
        const payMethod = cleanPayMethod(p.paymentMethod, 'نقدي');
        const checkedOutBy = cleanText(`${op.actorName} (${formatTimestamp()})`, 200);

        tx.set(hotelSubDocRef(hotelId, 'archive', archiveId), {
          id: archiveId,
          roomNumber: cleanText(freshRoom.number, 30),
          roomType: cleanText(freshRoom.type, 40),
          beds: cleanText(freshRoom.beds, 20),
          fromDate: cleanDate(freshRoom.fromDate),
          toDate: cleanDate(freshRoom.toDate),
          guestName: cleanText(freshRoom.guestName, 120),
          companyName: cleanText(company, 120),
          phone: cleanPhone(freshRoom.phone),
          nights: clampArchiveInt(nightsNum, 0, 3650),
          guestsCount: clampArchiveInt(guestsNum, 1, 100),
          groupPersonPrice: company ? clampArchiveMoney(cleanNum(freshRoom.groupPersonPrice)) : 0,
          price: clampArchiveMoney(cleanNum(freshRoom.price)),
          discountPercent: 0,
          discountAmount: !company ? clampArchiveMoney(cleanNum(freshRoom.discountAmount)) : 0,
          totalAmount: safeComputedTotal,
          paidAmount: safeComputedTotal,
          remainingAmount: 0,
          latePenalty: safeLatePenalty,
          fines: safeFines,
          paymentMethod: company ? 'كروب / شركة' : payMethod,
          notes: cleanText(`${freshRoom.notes}${replayPenaltyNote} [إخلاء متزامن من العمل دون إنترنت]`, 700),
          lastModifiedBy: cleanText(freshRoom.lastModifiedBy, 500),
          checkedOutBy,
          totalDisplay: company && safeComputedTotal <= 0 ? 'حساب شركة' : String(safeComputedTotal),
          checkoutDay: extractCheckoutDay(checkedOutBy, freshRoom.toDate),
          ownerUid: freshRoom.ownerUid,
          createdAt: serverTimestamp(),
        });
        tx.update(hotelSubDocRef(hotelId, 'rooms', freshRoom.id), buildStaffRoomUpdateFields(emptyCleaningRoomFields(freshRoom)));
        tx.update(hotelSubDocRef(hotelId, 'public_rooms', freshRoom.id), {
          status: 'تحت التنظيف',
          isAvailable: false,
          updatedAt: serverTimestamp(),
        });
      });
      invalidateArchiveCache();
      return;
    }

    case 'checkoutCompanyGroupRooms': {
      const target = cleanText(p.companyName, 120);
      const rooms = await readRoomsDocs(hotelId);
      const matched = rooms.filter((r) => r.status === 'مشغولة' && String(r.companyName || '').trim() === target);
      if (matched.length === 0) return;
      const stamp = cleanText(String(p.checkoutStamp || `${op.actorName} (إخلاء كروب ${target})`), 200);
      const batch = writeBatch(db);
      for (const r of matched) {
        const archiveId = `${op.idempotencyKey}_${r.id}`.slice(0, 120);
        const existingArc = await getDoc(hotelSubDocRef(hotelId, 'archive', archiveId));
        if (existingArc.exists()) continue;
        const nightsNum = clampArchiveInt(calcNightsBetweenDates(r.fromDate, r.toDate) || Number(r.nights) || 0, 0, 3650);
        const guestsNum = clampArchiveInt(r.guestsCount || 1, 1, 100);
        const safeGroupTotal = clampArchiveMoney(cleanNum(r.totalAmount));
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
          nights: nightsNum,
          guestsCount: guestsNum,
          groupPersonPrice: clampArchiveMoney(cleanNum(r.groupPersonPrice)),
          price: clampArchiveMoney(cleanNum(r.price)),
          discountPercent: 0,
          discountAmount: 0,
          totalAmount: safeGroupTotal,
          paidAmount: safeGroupTotal,
          remainingAmount: 0,
          paymentMethod: 'كروب / شركة',
          notes: cleanText(`${r.notes} [إخلاء جماعي لكروب/شركة: ${target}]`, 700),
          lastModifiedBy: cleanText(r.lastModifiedBy, 500),
          checkedOutBy: stamp,
          totalDisplay: safeGroupTotal > 0 ? String(safeGroupTotal) : 'حساب شركة',
          checkoutDay: extractCheckoutDay(stamp, r.toDate),
          ownerUid: r.ownerUid,
          createdAt: serverTimestamp(),
        });
        batch.update(hotelSubDocRef(hotelId, 'rooms', r.id), buildStaffRoomUpdateFields(emptyCleaningRoomFields(r)));
        batch.update(hotelSubDocRef(hotelId, 'public_rooms', r.id), {
          status: 'تحت التنظيف',
          isAvailable: false,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      invalidateArchiveCache();
      return;
    }

    case 'addExpense': {
      const expenseId = String(p.expenseId || op.idempotencyKey);
      try {
        const existing = await getDoc(hotelSubDocRef(hotelId, 'expenses', expenseId));
        if (existing.exists()) return;
      } catch {
        // Non-owner staff cannot read expenses; Firestore create rules enforce non-overwrite.
      }
      const pub = await readHotelPublicDoc(hotelId);
      const category = cleanText(p.category, 100);
      const nextCategories = mergeExpenseCategories(pub?.expenseCategories, [category]);
      const batch = writeBatch(db);
      batch.set(hotelSubDocRef(hotelId, 'expenses', expenseId), {
        id: expenseId,
        category,
        amount: Math.round(cleanNum(p.amount)),
        expenseDate: cleanDate(p.expenseDate) || getIsoDateDaysFromNow(0),
        note: cleanText(p.note, 400),
        recordedBy: cleanText(op.actorName, 80) || 'Admin',
        ownerUid,
        createdAt: serverTimestamp(),
      });
      if (pub && !arraysEqual(pub.expenseCategories, nextCategories)) {
        batch.update(hotelPublicRef(hotelId), {
          expenseCategories: nextCategories,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return;
    }

    case 'updateExpense': {
      const expenseId = String(p.expenseId || '');
      const pub = await readHotelPublicDoc(hotelId);
      const category = cleanText(p.category, 100);
      const nextCategories = mergeExpenseCategories(pub?.expenseCategories, [category]);
      const batch = writeBatch(db);
      batch.update(hotelSubDocRef(hotelId, 'expenses', expenseId), {
        category,
        amount: Math.round(cleanNum(p.amount)),
        expenseDate: cleanDate(p.expenseDate) || getIsoDateDaysFromNow(0),
        note: cleanText(p.note, 400),
      });
      if (pub && !arraysEqual(pub.expenseCategories, nextCategories)) {
        batch.update(hotelPublicRef(hotelId), {
          expenseCategories: nextCategories,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return;
    }

    case 'deleteExpense': {
      await deleteDoc(hotelSubDocRef(hotelId, 'expenses', String(p.expenseId || '')));
      return;
    }

    case 'addDailyExpense':
    case 'addVoucher': {
      const voucherId = String(p.voucherId || op.idempotencyKey);
      try {
        const existing = await getDoc(hotelSubDocRef(hotelId, 'vouchers', voucherId));
        if (existing.exists()) return;
      } catch {
        // Non-owner staff cannot read vouchers; Firestore create rules reject duplicates (update: false).
      }
      const expenseId = String(p.expenseId || '');
      const category = cleanText(p.category, 100);
      const pub = await readHotelPublicDoc(hotelId);
      const nextCategories = mergeExpenseCategories(pub?.expenseCategories, [category]);
      const batch = writeBatch(db);
      batch.set(hotelSubDocRef(hotelId, 'vouchers', voucherId), {
        id: voucherId,
        voucherNumber: cleanText(p.voucherNumber, 40) || generateVoucherNumber(),
        partyName: cleanText(p.partyName, 120) || op.actorName,
        category,
        amount: Math.round(cleanNum(p.amount)),
        voucherDate: cleanDate(p.voucherDate || p.expenseDate) || getIsoDateDaysFromNow(0),
        note: cleanText(p.note, 400),
        recordedBy: cleanText(p.recordedBy || op.actorName, 80),
        linkedExpenseId: expenseId,
        ownerUid,
        createdAt: serverTimestamp(),
      });
      if (expenseId && p.includeInExpenses !== false) {
        batch.set(hotelSubDocRef(hotelId, 'expenses', expenseId), {
          id: expenseId,
          category,
          amount: Math.round(cleanNum(p.amount)),
          expenseDate: cleanDate(p.voucherDate || p.expenseDate) || getIsoDateDaysFromNow(0),
          note: cleanText(p.expNote || p.note, 400),
          recordedBy: cleanText(p.recordedBy || op.actorName, 80),
          voucherId,
          ownerUid,
          createdAt: serverTimestamp(),
        });
      }
      if (pub && !arraysEqual(pub.expenseCategories, nextCategories)) {
        batch.update(hotelPublicRef(hotelId), {
          expenseCategories: nextCategories,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return;
    }

    case 'deleteVoucher': {
      const batch = writeBatch(db);
      batch.delete(hotelSubDocRef(hotelId, 'vouchers', String(p.voucherId || '')));
      const linked = String(p.linkedExpenseId || '').trim();
      if (linked && isValidTenantId(linked)) {
        batch.delete(hotelSubDocRef(hotelId, 'expenses', linked));
      }
      await batch.commit();
      return;
    }

    case 'addHrEntry': {
      const entryId = String(p.entryId || op.idempotencyKey);
      const existing = await getDoc(hotelSubDocRef(hotelId, 'hr_entries', entryId));
      if (existing.exists()) return;
      await setDoc(hotelSubDocRef(hotelId, 'hr_entries', entryId), {
        id: entryId,
        employeeName: cleanText(p.employeeName, 60),
        kind: p.kind === 'leave' ? 'leave' : 'advance',
        amount: Math.round(cleanNum(p.amount)),
        leaveDays: Number(p.leaveDays || 0),
        fromDate: cleanDate(p.fromDate),
        toDate: cleanDate(p.toDate),
        entryDate: cleanDate(p.entryDate) || getIsoDateDaysFromNow(0),
        note: cleanText(p.note, 400),
        ownerUid,
        createdAt: serverTimestamp(),
      });
      return;
    }

    case 'deleteHrEntry': {
      await deleteDoc(hotelSubDocRef(hotelId, 'hr_entries', String(p.entryId || '')));
      return;
    }

    case 'updateHotelSettings': {
      const pubUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if ('hotelName' in p && p.hotelName !== undefined) {
        pubUpdates.hotelName = cleanText(p.hotelName, 80);
      }
      if ('hotelPhone' in p && p.hotelPhone !== undefined) {
        pubUpdates.hotelPhone = cleanPhone(p.hotelPhone);
      }
      if ('hotelEmail' in p && p.hotelEmail !== undefined) {
        pubUpdates.hotelEmail = cleanText(p.hotelEmail, 120);
      }
      if ('hotelAddress' in p && p.hotelAddress !== undefined) {
        pubUpdates.hotelAddress = cleanText(p.hotelAddress, 240);
      }
      if (p.removeLogo) {
        pubUpdates.hotelLogo = '';
      } else if ('hotelLogo' in p && p.hotelLogo !== undefined) {
        const resolved = resolveRefWithMap(String(p.hotelLogo || ''), mediaRefMap);
        if (resolved && !resolved.startsWith('local-media:')) {
          pubUpdates.hotelLogo = cleanExternalOrRefUrl(resolved);
        }
      }
      if ('hotelBarcode' in p && p.hotelBarcode !== undefined) {
        const resolved = resolveRefWithMap(String(p.hotelBarcode || ''), mediaRefMap);
        if (!resolved) {
          pubUpdates.hotelBarcode = '';
        } else if (!resolved.startsWith('local-media:')) {
          pubUpdates.hotelBarcode = cleanExternalOrRefUrl(resolved);
        }
      }
      if (Array.isArray(p.carouselTexts)) {
        pubUpdates.carouselTexts = p.carouselTexts
          .map((t) => cleanText(t, 160))
          .filter(Boolean)
          .slice(0, 10);
      }
      if (Array.isArray(p.carouselImages)) {
        pubUpdates.carouselImages = resolveRefListWithMap(p.carouselImages, mediaRefMap).slice(0, 10);
      }
      if ('hideLoginButton' in p && typeof p.hideLoginButton === 'boolean') {
        pubUpdates.hideLoginButton = p.hideLoginButton;
      }
      if ('hideServicesButton' in p && typeof p.hideServicesButton === 'boolean') {
        pubUpdates.hideServicesButton = p.hideServicesButton;
      }
      await updateDoc(hotelPublicRef(hotelId), pubUpdates);
      return;
    }

    case 'addEmployee': {
      const empId = String(p.empId || op.idempotencyKey || generateSafeId('emp'));
      const name = cleanText(p.name, 60);
      const passwordHash = String(p.passwordHash || '').trim();
      if (!name || !passwordHash) return;
      const existingById = await getDoc(hotelSubDocRef(hotelId, 'employees', empId));
      if (existingById.exists()) return;
      const emps = await readEmployeesDocs(hotelId);
      if (emps.some((e) => e.name.toLowerCase() === name.toLowerCase())) return;
      await setDoc(hotelSubDocRef(hotelId, 'employees', empId), {
        id: empId,
        name,
        passwordHash,
        salary: Math.max(0, Math.round(cleanNum(p.salary))),
        ownerUid,
        createdAt: serverTimestamp(),
      });
      return;
    }

    case 'updateEmployee': {
      const emps = await readEmployeesDocs(hotelId);
      const origName = cleanText(p.originalName, 60);
      const target =
        emps.find((e) => p.empId && e.id === String(p.empId)) ||
        emps.find((e) => origName && e.name.toLowerCase() === origName.toLowerCase());
      if (!target) return;
      const newName = cleanText(p.newName || target.name, 60);
      const updates: Record<string, unknown> = {
        name: newName,
        updatedAt: serverTimestamp(),
      };
      if (p.passwordHash) {
        updates.passwordHash = String(p.passwordHash);
      }
      if (p.salary !== undefined) {
        updates.salary = Math.max(0, Math.round(cleanNum(p.salary)));
      }
      const nextReplayRole = normalizeEmployeeAccessRole(p.accessRole);
      if (nextReplayRole) {
        updates.accessRole = nextReplayRole;
      }
      await updateDoc(hotelSubDocRef(hotelId, 'employees', target.id), updates);
      return;
    }

    case 'updateEmployeeSalary': {
      const emps = await readEmployeesDocs(hotelId);
      const empName = cleanText(p.employeeName, 60);
      const target =
        emps.find((e) => p.empId && e.id === String(p.empId)) ||
        emps.find((e) => empName && e.name.toLowerCase() === empName.toLowerCase());
      if (!target) return;
      await updateDoc(hotelSubDocRef(hotelId, 'employees', target.id), {
        salary: Math.max(0, Math.round(cleanNum(p.salary))),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    case 'deleteEmployee': {
      const emps = await readEmployeesDocs(hotelId);
      const name = cleanText(p.name, 60);
      const target =
        emps.find((e) => p.empId && e.id === String(p.empId)) ||
        emps.find((e) => name && e.name.toLowerCase() === name.toLowerCase());
      if (!target) return;
      await deleteDoc(hotelSubDocRef(hotelId, 'employees', target.id));
      return;
    }

    case 'updateTaxPercent': {
      const taxPercent = Math.max(0, Math.min(100, Number(p.taxPercent) || 0));
      await updateDoc(hotelPrivateRef(hotelId), {
        taxPercent,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    case 'addRoom': {
      const number = cleanText(p.number, 30);
      const type = String(p.type || 'مفردة').trim() as RoomType;
      const beds = normalizeBedsFormula(String(p.beds || '1'), '1').slice(0, 20);
      if (!number || !ROOM_TYPES.includes(type)) return;
      const existingRooms = await readRoomsDocs(hotelId);
      if (existingRooms.some((r) => r.number.toLowerCase() === number.toLowerCase())) return;
      const imageRefs = resolveRefListWithMap(p.images, mediaRefMap).slice(0, 6);
      await runTransaction(db, async (tx) => {
        const pubSnap = await tx.get(hotelPublicRef(hotelId));
        if (!pubSnap.exists()) throw new Error('إعدادات الفندق غير موجودة.');
        const freshPub = pubSnap.data() as HotelPublicDoc;
        const freshRowIndex = Math.max(2, Number(freshPub.nextRowCounter || 2));
        if (freshRowIndex > 5000) throw new Error('تم الوصول إلى الحد الأقصى لعدد الغرف (5000).');
        const freshRoomId = `room_${freshRowIndex}`;
        const roomPayload: RoomDoc = {
          id: freshRoomId,
          rowIndex: freshRowIndex,
          number,
          type,
          beds,
          floor: cleanText(p.floor, 20),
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
          ownerUid: freshPub.ownerUid,
        };
        tx.set(hotelSubDocRef(hotelId, 'rooms', freshRoomId), buildWritableRoomFields(roomPayload));
        tx.set(hotelSubDocRef(hotelId, 'public_rooms', freshRoomId), toPublicRoomPayload(roomPayload));
        tx.update(hotelPublicRef(hotelId), {
          nextRowCounter: freshRowIndex + 1,
          updatedAt: serverTimestamp(),
        });
      });
      return;
    }

    case 'updateRoom': {
      const rowIndex = Number(p.rowIndex);
      const rooms = await readRoomsDocs(hotelId);
      const roomNumFallback = String(p.roomNumber || p.number || '').trim().toLowerCase();
      const target =
        rooms.find((r) => r.rowIndex === rowIndex) ||
        (roomNumFallback ? rooms.find((r) => r.number.toLowerCase() === roomNumFallback) : undefined);
      if (!target) return;
      const number = cleanText(p.number ?? target.number, 30);
      const type = String(p.type ?? target.type).trim() as RoomType;
      const beds = normalizeBedsFormula(String(p.beds ?? target.beds), '1').slice(0, 20);
      const updated: RoomDoc = {
        ...target,
        number,
        type: ROOM_TYPES.includes(type) ? type : target.type,
        beds,
        ...(p.floor !== undefined ? { floor: cleanText(p.floor, 20) } : {}),
      };
      if (typeof p.isMaintenance === 'boolean' && target.status !== 'مشغولة') {
        updated.status = p.isMaintenance
          ? 'تحت الصيانة'
          : target.status === 'تحت الصيانة'
            ? 'متاحة'
            : target.status;
      }
      if (Array.isArray(p.images)) {
        updated.images = resolveRefListWithMap(p.images, mediaRefMap).slice(0, 6);
      }
      const batch = writeBatch(db);
      batch.set(hotelSubDocRef(hotelId, 'rooms', updated.id), buildWritableRoomFields(updated));
      batch.set(hotelSubDocRef(hotelId, 'public_rooms', updated.id), toPublicRoomPayload(updated));
      await batch.commit();
      return;
    }

    case 'deleteRoom': {
      const rowIndex = Number(p.rowIndex);
      const rooms = await readRoomsDocs(hotelId);
      const roomNumFallback = String(p.roomNumber || '').trim().toLowerCase();
      const target =
        rooms.find((r) => r.rowIndex === rowIndex) ||
        (roomNumFallback ? rooms.find((r) => r.number.toLowerCase() === roomNumFallback) : undefined);
      if (!target) return;
      const batch = writeBatch(db);
      batch.delete(hotelSubDocRef(hotelId, 'rooms', target.id));
      batch.delete(hotelSubDocRef(hotelId, 'public_rooms', target.id));
      await batch.commit();
      return;
    }

    case 'restoreUndoSnapshot': {
      const undoPayload = p.undoPayload as UndoSnapshotPayload | undefined;
      if (!undoPayload?.type) return;
      const rooms = await readRoomsDocs(hotelId);
      const batch = writeBatch(db);
      const applySnap = (ri: number, snapshotRoom: RoomData) => {
        const existing =
          rooms.find((r) => r.rowIndex === ri) ||
          (snapshotRoom?.number
            ? rooms.find((r) => r.number.toLowerCase() === snapshotRoom.number.toLowerCase())
            : undefined);
        if (!existing || !snapshotRoom) return;
        const merged: RoomDoc = {
          ...existing,
          ...snapshotRoom,
          id: existing.id,
          rowIndex: existing.rowIndex,
          ownerUid: existing.ownerUid,
        };
        batch.update(hotelSubDocRef(hotelId, 'rooms', existing.id), buildStaffRoomUpdateFields(merged));
        batch.update(hotelSubDocRef(hotelId, 'public_rooms', existing.id), {
          status: merged.status,
          isAvailable: String(merged.status || '').trim() === 'متاحة',
          hasBooking: Boolean(merged.hasBooking),
          updatedAt: serverTimestamp(),
        });
      };
      if (undoPayload.type === 'room_snapshot' && undoPayload.roomSnapshot) {
        applySnap(Number(undoPayload.roomSnapshot.rowIndex), undoPayload.roomSnapshot.room);
      } else if (undoPayload.type === 'multi_rooms_snapshot' && Array.isArray(undoPayload.roomsList)) {
        for (const item of undoPayload.roomsList) {
          applySnap(Number(item.rowIndex), item.room);
        }
        if (undoPayload.companyName && undoPayload.checkoutStamp) {
          const currentUid = auth.currentUser?.uid || '';
          const comp = String(undoPayload.companyName).trim();
          const stamp = String(undoPayload.checkoutStamp).trim();
          const archive = await readArchiveDocs(hotelId, true);
          for (const a of archive) {
            if (currentUid && a.ownerUid === currentUid && a.companyName === comp && a.checkedOutBy === stamp) {
              batch.delete(hotelSubDocRef(hotelId, 'archive', a.id));
            }
          }
        }
      }
      await batch.commit();
      invalidateArchiveCache();
      return;
    }

    case 'savePlayConfig': {
      const cfg = p.playConfig as PlayStoreConfig | undefined;
      if (!cfg) return;
      await persistPlayConfigDoc(
        normalizePlayConfigBrand(cfg),
        { actorName: op.actorName, actorRole: op.actorRole },
        hotelId
      );
      return;
    }

    case 'updateAdminCredentials': {
      const newHash = String(p.newPasswordHash || '').trim();
      if (!newHash) return;
      await updateDoc(hotelPrivateRef(hotelId), {
        adminPasswordHash: newHash,
        updatedAt: serverTimestamp(),
      });
      return;
    }
  }
}

registerOfflineSyncHandlers({
  executeOp: executeQueuedHotelOp,
  uploadMedia: uploadOfflineMediaRecord,
  onReconnect: async (hotelId) => {
    await checkCentralBrowserRevocationOnReconnect(hotelId);
  },
  onAfterSync: async (hotelId) => {
    invalidateArchiveCache();
    invalidateFinancialCaches();
    await checkCentralBrowserRevocationOnReconnect(hotelId);
    if (activeSession && activeSession.hotelId === hotelId && offlineStateRefreshHandler) {
      const fresh = await buildFullAppState(activeSession);
      offlineStateRefreshHandler(fresh);
    }
  },
});

void initOfflineSyncEngine();
