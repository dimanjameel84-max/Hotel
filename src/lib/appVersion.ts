declare const __APP_VERSION__: string | undefined;

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim()
    ? __APP_VERSION__.trim()
    : '1.0.0';

export const UPDATE_DISMISS_STORAGE_KEY = 'rtm_update_dismissed_v1';
export const UPDATE_DISMISS_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const UPDATE_FETCH_TIMEOUT_MS = 6000;

export type UpdateNotesMap = Partial<Record<'ar' | 'en' | 'ckb' | 'kmr', string>>;

export interface RemoteVersionInfo {
  version: string;
  releaseDate: string;
  notes: string;
  notesByLang: UpdateNotesMap;
  detailsUrl: string;
}

export interface DismissedUpdateRecord {
  version: string;
  dismissedAt: number;
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string;
}

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseVersion(raw: unknown): ParsedSemver | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = SEMVER_RE.exec(trimmed);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }
  return {
    major,
    minor,
    patch,
    prerelease: match[4] || '',
  };
}

export function normalizeVersionLabel(raw: string): string {
  const parsed = parseVersion(raw);
  if (!parsed) return '';
  return parsed.prerelease
    ? `${parsed.major}.${parsed.minor}.${parsed.patch}-${parsed.prerelease}`
    : `${parsed.major}.${parsed.minor}.${parsed.patch}`;
}

/**
 * Compares two semantic version strings.
 * Returns 1 if a > b, -1 if a < b, 0 if equal, or null if either is invalid.
 */
export function compareVersions(a: string, b: string): -1 | 0 | 1 | null {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return null;

  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;

  // Release version is newer than prerelease with identical core numbers
  if (pa.prerelease === pb.prerelease) return 0;
  if (!pa.prerelease) return 1;
  if (!pb.prerelease) return -1;

  const cmp = pa.prerelease.localeCompare(pb.prerelease, undefined, { numeric: true });
  return cmp === 0 ? 0 : cmp > 0 ? 1 : -1;
}

export function isNewerVersion(remoteVersion: string, currentVersion: string = APP_VERSION): boolean {
  return compareVersions(remoteVersion, currentVersion) === 1;
}

export function sanitizeUpdateDetailsUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return '';

  // Allow safe same-origin relative paths (reject protocol-relative //evil.com)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }

  return '';
}

function cleanShortText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function normalizeRemoteVersionInfo(raw: unknown): RemoteVersionInfo | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.version === 'string' ? normalizeVersionLabel(obj.version) : '';
  if (!version) return null;

  const rawDate = typeof obj.releaseDate === 'string' ? obj.releaseDate.trim() : '';
  const releaseDate = DATE_RE.test(rawDate) ? rawDate : '';

  let notes = '';
  const notesByLang: UpdateNotesMap = {};
  if (typeof obj.notes === 'string') {
    notes = cleanShortText(obj.notes, 400);
  } else if (obj.notes && typeof obj.notes === 'object' && !Array.isArray(obj.notes)) {
    const map = obj.notes as Record<string, unknown>;
    (['ar', 'en', 'ckb', 'kmr'] as const).forEach((code) => {
      const val = cleanShortText(map[code], 400);
      if (val) notesByLang[code] = val;
    });
    notes = notesByLang.ar || notesByLang.en || notesByLang.ckb || notesByLang.kmr || '';
  }

  return {
    version,
    releaseDate,
    notes,
    notesByLang,
    detailsUrl: sanitizeUpdateDetailsUrl(obj.detailsUrl),
  };
}

export function selectReleaseNotesForLang(
  info: Pick<RemoteVersionInfo, 'notes' | 'notesByLang'> | null | undefined,
  lang: 'ar' | 'en' | 'ckb' | 'kmr'
): string {
  if (!info) return '';
  return info.notesByLang[lang] || info.notes || info.notesByLang.ar || info.notesByLang.en || '';
}

export function readDismissedUpdateRecord(): DismissedUpdateRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(UPDATE_DISMISS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DismissedUpdateRecord>;
    if (
      typeof parsed.version !== 'string' ||
      !parseVersion(parsed.version) ||
      typeof parsed.dismissedAt !== 'number' ||
      !Number.isFinite(parsed.dismissedAt)
    ) {
      return null;
    }
    return {
      version: normalizeVersionLabel(parsed.version),
      dismissedAt: parsed.dismissedAt,
    };
  } catch {
    return null;
  }
}

export function saveDismissedUpdateRecord(version: string, now: number = Date.now()): void {
  if (typeof window === 'undefined') return;
  const normalized = normalizeVersionLabel(version);
  if (!normalized) return;
  try {
    const payload: DismissedUpdateRecord = { version: normalized, dismissedAt: now };
    window.localStorage.setItem(UPDATE_DISMISS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function isUpdateDismissed(
  version: string,
  record: DismissedUpdateRecord | null,
  now: number = Date.now(),
  cooldownMs: number = UPDATE_DISMISS_COOLDOWN_MS
): boolean {
  if (!record || !version) return false;
  if (compareVersions(version, record.version) !== 0) {
    // A newer (different) version should always be shown immediately
    return false;
  }
  return now - record.dismissedAt < cooldownMs;
}

export interface UpdateEvaluationResult {
  hasUpdate: boolean;
  shouldNotify: boolean;
  remote: RemoteVersionInfo | null;
}

export function evaluateUpdateCheck(
  rawPayload: unknown,
  currentVersion: string = APP_VERSION,
  dismissed: DismissedUpdateRecord | null = null,
  now: number = Date.now()
): UpdateEvaluationResult {
  const remote = normalizeRemoteVersionInfo(rawPayload);
  if (!remote) {
    return { hasUpdate: false, shouldNotify: false, remote: null };
  }
  if (!isNewerVersion(remote.version, currentVersion)) {
    return { hasUpdate: false, shouldNotify: false, remote };
  }
  const suppressed = isUpdateDismissed(remote.version, dismissed, now);
  return {
    hasUpdate: true,
    shouldNotify: !suppressed,
    remote,
  };
}

/**
 * Fetches /version.json safely from the same origin with strict timeout and no caching.
 * Returns null quietly when offline, unreachable, or invalid.
 */
export async function fetchRemoteVersionInfo(
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = UPDATE_FETCH_TIMEOUT_MS
): Promise<RemoteVersionInfo | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  try {
    if (controller) {
      timer = setTimeout(() => controller.abort(), timeoutMs);
    }
    const res = await fetchImpl(`/version.json?_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) return null;
    const data: unknown = await res.json();
    return normalizeRemoteVersionInfo(data);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
