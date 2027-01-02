import type { UserRole } from '../types';

const SESSION_META_KEY = 'rtm_active_session_meta_v1';

export interface PersistedSessionMeta {
  uid: string;
  hotelId: string;
  role: UserRole;
  name: string;
  expiresAt: number;
  remember?: boolean;
}

/**
 * Persists only non-secret UI session context so refreshing the page does not
 * force re-entry of the PIN. When the user opts in (`remember: true`), context
 * is stored in localStorage to survive closing/reopening the browser or PWA;
 * otherwise it stays in tab-scoped sessionStorage for fast, temporary sessions.
 * Contains no passwords, PINs, or bearer tokens; always validated against
 * the live Firebase Auth uid on restore and cleared explicitly on logout.
 */
function parseAndValidateSessionMeta(raw: string | null): PersistedSessionMeta | null {
  if (!raw) return null;
  const parsed = JSON.parse(raw) as Partial<PersistedSessionMeta>;
  if (
    !parsed ||
    typeof parsed.uid !== 'string' ||
    !parsed.uid ||
    typeof parsed.hotelId !== 'string' ||
    !parsed.hotelId ||
    (parsed.role !== 'ADMIN' && parsed.role !== 'EMP') ||
    typeof parsed.name !== 'string' ||
    !parsed.name ||
    typeof parsed.expiresAt !== 'number' ||
    !Number.isFinite(parsed.expiresAt) ||
    Date.now() > parsed.expiresAt
  ) {
    return null;
  }
  return {
    uid: parsed.uid,
    hotelId: parsed.hotelId,
    role: parsed.role,
    name: parsed.name,
    expiresAt: parsed.expiresAt,
    remember: parsed.remember === true,
  };
}

export function savePersistedSessionMeta(meta: PersistedSessionMeta): void {
  if (typeof window === 'undefined') return;
  const remember = meta.remember === true;
  const serialized = JSON.stringify({ ...meta, remember });
  if (remember) {
    try {
      window.localStorage.setItem(SESSION_META_KEY, serialized);
    } catch {
      // ignore storage quota or privacy mode restrictions
    }
    try {
      window.sessionStorage.removeItem(SESSION_META_KEY);
    } catch {
      // ignore storage restrictions
    }
    return;
  }
  try {
    window.sessionStorage.setItem(SESSION_META_KEY, serialized);
  } catch {
    // ignore storage quota or privacy mode restrictions
  }
  try {
    window.localStorage.removeItem(SESSION_META_KEY);
  } catch {
    // ignore storage restrictions
  }
}

export function loadPersistedSessionMeta(): PersistedSessionMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    // Check active tab session first for immediate, non-persistent sessions
    const rawSession = window.sessionStorage.getItem(SESSION_META_KEY);
    if (rawSession) {
      const validSession = parseAndValidateSessionMeta(rawSession);
      if (!validSession) {
        try {
          window.sessionStorage.removeItem(SESSION_META_KEY);
        } catch {
          // ignore
        }
        return null;
      }
      return validSession;
    }

    // Only restore cross-restart sessions when the user explicitly opted in
    const rawLocal = window.localStorage.getItem(SESSION_META_KEY);
    if (!rawLocal) return null;
    const validLocal = parseAndValidateSessionMeta(rawLocal);
    if (!validLocal || !validLocal.remember) {
      clearPersistedSessionMeta();
      return null;
    }
    return validLocal;
  } catch {
    clearPersistedSessionMeta();
    return null;
  }
}

export function clearPersistedSessionMeta(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SESSION_META_KEY);
  } catch {
    // ignore storage restrictions
  }
  try {
    window.sessionStorage.removeItem(SESSION_META_KEY);
  } catch {
    // ignore storage restrictions
  }
}

/* ==================== Existing Browser Recognition / Offline Trust ==================== */

const TRUSTED_BROWSER_KEY = 'rtm_trusted_browser_v1';

export interface TrustedBrowserAccountEntry {
  role: UserRole;
  name: string;
  savedAt: number;
  lastVerifiedAt: number;
}

export interface TrustedBrowserRecord {
  version: 1;
  deviceId: string;
  hotelId: string;
  uid: string;
  email?: string;
  epoch: number;
  savedAt: number;
  lastVerifiedAt: number;
  revoked?: boolean;
  accounts: TrustedBrowserAccountEntry[];
}

export interface RemoteBrowserTrustState {
  trustedBrowsers?: string[];
  revokedBrowserIds?: string[];
  minTrustEpoch?: number;
}

export interface SerializedTrustedBrowser {
  deviceId: string;
  epoch: number;
  savedAt: number;
  lastVerifiedAt: number;
  label: string;
  accounts: Array<{ role: UserRole; name: string }>;
}

function isValidDeviceIdString(v: unknown): v is string {
  return typeof v === 'string' && /^dev_[0-9a-fA-F]{8,32}$/.test(v.trim());
}

function normalizeTrustEpoch(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

export function detectBrowserLabel(): string {
  if (typeof navigator === 'undefined') return 'Browser';
  const ua = String(navigator.userAgent || '');
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  let os = '';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return os ? `${browser} / ${os}` : browser;
}

export function serializeTrustedBrowserEntry(entry: SerializedTrustedBrowser): string {
  const safeId = entry.deviceId.trim();
  const safeEpoch = Math.max(1, normalizeTrustEpoch(entry.epoch) || 1);
  const safeSaved = Math.max(0, Math.floor(Number(entry.savedAt || Date.now())));
  const safeSeen = Math.max(safeSaved, Math.floor(Number(entry.lastVerifiedAt || safeSaved)));
  const safeLabel = encodeURIComponent(String(entry.label || 'Browser').replace(/\|/g, ' ').trim().slice(0, 32));
  const accParts: string[] = [];
  for (const acc of entry.accounts || []) {
    if (acc.role !== 'ADMIN' && acc.role !== 'EMP') continue;
    const nm = String(acc.name || '').trim().slice(0, 40);
    if (!nm) continue;
    const enc = encodeURIComponent(`${acc.role === 'ADMIN' ? 'A' : 'E'}:${nm}`);
    const candidate = [...accParts, enc].join(',');
    if (candidate.length > 90) break;
    accParts.push(enc);
  }
  const full = `${safeId}|${safeEpoch}|${safeSaved}|${safeSeen}|${accParts.join(',')}|${safeLabel}`;
  return full.slice(0, 220);
}

export function parseTrustedBrowserEntry(raw: string): SerializedTrustedBrowser | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const parts = raw.split('|');
  if (parts.length < 6) return null;
  const deviceId = parts[0].trim();
  if (!isValidDeviceIdString(deviceId)) return null;
  const epoch = Math.floor(Number(parts[1]));
  const savedAt = Math.floor(Number(parts[2]));
  const lastVerifiedAt = Math.floor(Number(parts[3]));
  if (!Number.isFinite(epoch) || epoch < 1 || !Number.isFinite(savedAt) || savedAt <= 0) {
    return null;
  }
  const accounts: Array<{ role: UserRole; name: string }> = [];
  if (parts[4]) {
    for (const token of parts[4].split(',')) {
      if (!token) continue;
      try {
        const decoded = decodeURIComponent(token);
        const sepIdx = decoded.indexOf(':');
        if (sepIdx <= 0) continue;
        const prefix = decoded.slice(0, sepIdx);
        const nm = decoded.slice(sepIdx + 1).trim();
        if (!nm) continue;
        if (prefix === 'A') accounts.push({ role: 'ADMIN', name: nm });
        else if (prefix === 'E') accounts.push({ role: 'EMP', name: nm });
      } catch {
        // skip malformed account token
      }
    }
  }
  let label = 'Browser';
  try {
    const decodedLabel = decodeURIComponent(parts.slice(5).join('|')).trim();
    if (decodedLabel) label = decodedLabel.slice(0, 40);
  } catch {
    label = 'Browser';
  }
  return {
    deviceId,
    epoch,
    savedAt,
    lastVerifiedAt: Number.isFinite(lastVerifiedAt) && lastVerifiedAt > 0 ? lastVerifiedAt : savedAt,
    label,
    accounts,
  };
}

export function parseAndValidateTrustedBrowserRecord(raw: string | null): TrustedBrowserRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TrustedBrowserRecord>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !isValidDeviceIdString(parsed.deviceId) ||
      typeof parsed.hotelId !== 'string' ||
      !parsed.hotelId.trim() ||
      typeof parsed.uid !== 'string' ||
      !parsed.uid.trim() ||
      typeof parsed.epoch !== 'number' ||
      !Number.isFinite(parsed.epoch) ||
      parsed.epoch < 1 ||
      typeof parsed.savedAt !== 'number' ||
      !Number.isFinite(parsed.savedAt) ||
      parsed.savedAt <= 0 ||
      typeof parsed.lastVerifiedAt !== 'number' ||
      !Number.isFinite(parsed.lastVerifiedAt) ||
      !Array.isArray(parsed.accounts)
    ) {
      return null;
    }

    const validAccounts: TrustedBrowserAccountEntry[] = [];
    for (const acc of parsed.accounts) {
      if (
        !acc ||
        (acc.role !== 'ADMIN' && acc.role !== 'EMP') ||
        typeof acc.name !== 'string' ||
        !acc.name.trim() ||
        typeof acc.savedAt !== 'number' ||
        !Number.isFinite(acc.savedAt) ||
        typeof acc.lastVerifiedAt !== 'number' ||
        !Number.isFinite(acc.lastVerifiedAt)
      ) {
        return null;
      }
      validAccounts.push({
        role: acc.role,
        name: acc.name.trim(),
        savedAt: acc.savedAt,
        lastVerifiedAt: acc.lastVerifiedAt,
      });
    }

    return {
      version: 1,
      deviceId: parsed.deviceId.trim(),
      hotelId: parsed.hotelId.trim(),
      uid: parsed.uid.trim(),
      ...(typeof parsed.email === 'string' && parsed.email.trim()
        ? { email: parsed.email.trim() }
        : {}),
      epoch: Math.floor(parsed.epoch),
      savedAt: parsed.savedAt,
      lastVerifiedAt: parsed.lastVerifiedAt,
      revoked: parsed.revoked === true,
      accounts: validAccounts,
    };
  } catch {
    return null;
  }
}

export function saveTrustedBrowserRecord(record: TrustedBrowserRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TRUSTED_BROWSER_KEY, JSON.stringify(record));
  } catch {
    // ignore storage quota or privacy mode restrictions
  }
}

export function loadTrustedBrowserRecord(): TrustedBrowserRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TRUSTED_BROWSER_KEY);
    if (!raw) return null;
    const valid = parseAndValidateTrustedBrowserRecord(raw);
    if (!valid || valid.revoked) {
      if (!valid) clearTrustedBrowserRecord();
      return null;
    }
    return valid;
  } catch {
    clearTrustedBrowserRecord();
    return null;
  }
}

export function clearTrustedBrowserRecord(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TRUSTED_BROWSER_KEY);
  } catch {
    // ignore storage restrictions
  }
}

export function hasTrustedAccountForRole(
  record: TrustedBrowserRecord | null | undefined,
  role: UserRole,
  name: string
): boolean {
  if (!record || record.revoked) return false;
  const targetName = String(name || '').trim();
  if (!targetName) return false;
  return record.accounts.some(
    (acc) => acc.role === role && acc.name.trim() === targetName
  );
}

export function isTrustedBrowserRecordValid(
  record: TrustedBrowserRecord | null | undefined,
  expected: {
    deviceId: string;
    hotelId?: string;
    uid?: string;
    role?: UserRole;
    name?: string;
  }
): boolean {
  if (!record || record.version !== 1 || record.revoked) return false;
  if (!isValidDeviceIdString(expected.deviceId) || record.deviceId !== expected.deviceId) {
    return false;
  }
  if (expected.hotelId && record.hotelId !== expected.hotelId) {
    return false;
  }
  if (expected.uid && record.uid !== expected.uid) {
    return false;
  }
  if (record.accounts.length === 0) return false;
  if (expected.role && expected.name !== undefined) {
    return hasTrustedAccountForRole(record, expected.role, expected.name);
  }
  return true;
}

export function buildUpdatedTrustedBrowserRecord(
  existing: TrustedBrowserRecord | null,
  params: {
    deviceId: string;
    hotelId: string;
    uid: string;
    email?: string;
    role: UserRole;
    name: string;
    epoch: number;
    now?: number;
  }
): TrustedBrowserRecord {
  const now = params.now ?? Date.now();
  const safeEpoch = Math.max(1, Math.floor(params.epoch));
  const sameBinding =
    existing &&
    !existing.revoked &&
    existing.deviceId === params.deviceId &&
    existing.hotelId === params.hotelId &&
    existing.uid === params.uid;

  const baseAccounts = sameBinding ? [...existing.accounts] : [];
  const targetName = params.name.trim();
  const idx = baseAccounts.findIndex(
    (acc) => acc.role === params.role && acc.name === targetName
  );
  if (idx >= 0) {
    baseAccounts[idx] = {
      ...baseAccounts[idx],
      lastVerifiedAt: now,
    };
  } else {
    baseAccounts.push({
      role: params.role,
      name: targetName,
      savedAt: now,
      lastVerifiedAt: now,
    });
  }

  return {
    version: 1,
    deviceId: params.deviceId,
    hotelId: params.hotelId,
    uid: params.uid,
    ...(params.email ? { email: params.email } : sameBinding && existing.email ? { email: existing.email } : {}),
    epoch: safeEpoch,
    savedAt: sameBinding ? existing.savedAt : now,
    lastVerifiedAt: now,
    revoked: false,
    accounts: baseAccounts,
  };
}

export function isRevokedByCentralRecord(
  localRecord: TrustedBrowserRecord | null | undefined,
  remote: RemoteBrowserTrustState | null | undefined
): boolean {
  if (!localRecord || !remote) return false;
  const minEpoch = normalizeTrustEpoch(remote.minTrustEpoch);
  if (minEpoch > 0 && localRecord.epoch < minEpoch) {
    return true;
  }
  const revokedList = Array.isArray(remote.revokedBrowserIds) ? remote.revokedBrowserIds : [];
  if (revokedList.includes(localRecord.deviceId)) {
    return true;
  }
  if (Array.isArray(remote.trustedBrowsers)) {
    for (const raw of remote.trustedBrowsers) {
      const parsed = parseTrustedBrowserEntry(raw);
      if (parsed && parsed.deviceId === localRecord.deviceId && parsed.epoch > localRecord.epoch) {
        return true;
      }
    }
  }
  return false;
}
