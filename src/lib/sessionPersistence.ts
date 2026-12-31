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
