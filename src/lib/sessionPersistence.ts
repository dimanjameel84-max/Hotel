import type { UserRole } from '../types';

const SESSION_META_KEY = 'rtm_active_session_meta_v1';

export interface PersistedSessionMeta {
  uid: string;
  hotelId: string;
  role: UserRole;
  name: string;
  expiresAt: number;
}

/**
 * Persists only non-secret UI session context in tab-scoped sessionStorage so
 * refreshing the browser tab does not force reception staff to re-enter their PIN.
 * Contains no passwords or bearer tokens; always validated against the live
 * Firebase Auth uid on restore.
 */
export function savePersistedSessionMeta(meta: PersistedSessionMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage quota or privacy mode restrictions
  }
}

export function loadPersistedSessionMeta(): PersistedSessionMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_META_KEY);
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
      Date.now() > parsed.expiresAt
    ) {
      clearPersistedSessionMeta();
      return null;
    }
    return {
      uid: parsed.uid,
      hotelId: parsed.hotelId,
      role: parsed.role,
      name: parsed.name,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    clearPersistedSessionMeta();
    return null;
  }
}

export function clearPersistedSessionMeta(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_META_KEY);
  } catch {
    // ignore storage restrictions
  }
}
