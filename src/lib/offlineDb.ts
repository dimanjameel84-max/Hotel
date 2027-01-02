import type { AppStateResponse, PublicStateResponse } from '../types';
import type { OfflineMediaRecord, OfflineOperation } from './offlineSyncCore';

const DB_NAME = 'rtm_hotel_offline_v1';
const DB_VERSION = 1;
const STORE_SNAPSHOTS = 'snapshots';
const STORE_OUTBOX = 'outbox';
const STORE_MEDIA = 'media';
const STORE_META = 'meta';

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memoryFallbackSnapshots = new Map<string, unknown>();
const memoryFallbackOutbox = new Map<string, OfflineOperation>();
const memoryFallbackMedia = new Map<string, OfflineMediaRecord>();
const memoryFallbackMeta = new Map<string, unknown>();

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          const outbox = db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
          outbox.createIndex('hotelId', 'hotelId', { unique: false });
          outbox.createIndex('status', 'status', { unique: false });
          outbox.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_MEDIA)) {
          const media = db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
          media.createIndex('hotelId', 'hotelId', { unique: false });
          media.createIndex('synced', 'synced', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function randomDeviceId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return `dev_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const db = await openOfflineDb();
  if (!db) return (memoryFallbackMeta.get(key) as T) ?? null;
  try {
    const tx = db.transaction(STORE_META, 'readonly');
    const row = await idbReq<{ key: string; value: T } | undefined>(
      tx.objectStore(STORE_META).get(key)
    );
    return row ? row.value : null;
  } catch {
    return (memoryFallbackMeta.get(key) as T) ?? null;
  }
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  memoryFallbackMeta.set(key, value);
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_META, 'readwrite');
    await idbReq(tx.objectStore(STORE_META).put({ key, value }));
  } catch {
    // fallback already saved in memory
  }
}

export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await getMeta<string>('deviceId');
  if (existing && typeof existing === 'string' && existing.startsWith('dev_')) return existing;
  const created = randomDeviceId();
  await setMeta('deviceId', created);
  return created;
}

export async function saveAppSnapshot(hotelId: string, state: AppStateResponse): Promise<void> {
  if (!hotelId) return;
  const key = `${hotelId}::app`;
  const entry = { key, value: state, cachedAt: Date.now() };
  const db = await openOfflineDb();
  if (!db) {
    memoryFallbackSnapshots.set(key, entry);
    return;
  }
  try {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
    await idbReq(tx.objectStore(STORE_SNAPSHOTS).put(entry));
    memoryFallbackSnapshots.delete(key);
  } catch {
    memoryFallbackSnapshots.set(key, entry);
  }
}

export async function loadAppSnapshot(
  hotelId: string
): Promise<{ value: AppStateResponse; cachedAt: number } | null> {
  if (!hotelId) return null;
  const key = `${hotelId}::app`;
  const db = await openOfflineDb();
  if (!db) return (memoryFallbackSnapshots.get(key) as { value: AppStateResponse; cachedAt: number }) ?? null;
  try {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
    const row = await idbReq<{ key: string; value: AppStateResponse; cachedAt: number } | undefined>(
      tx.objectStore(STORE_SNAPSHOTS).get(key)
    );
    return row ? { value: row.value, cachedAt: row.cachedAt } : null;
  } catch {
    return (memoryFallbackSnapshots.get(key) as { value: AppStateResponse; cachedAt: number }) ?? null;
  }
}

export async function savePublicSnapshot(hotelId: string, state: PublicStateResponse): Promise<void> {
  if (!hotelId) return;
  const key = `${hotelId}::public`;
  const entry = { key, value: state, cachedAt: Date.now() };
  const db = await openOfflineDb();
  if (!db) {
    memoryFallbackSnapshots.set(key, entry);
    return;
  }
  try {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
    await idbReq(tx.objectStore(STORE_SNAPSHOTS).put(entry));
    memoryFallbackSnapshots.delete(key);
  } catch {
    memoryFallbackSnapshots.set(key, entry);
  }
}

export async function loadPublicSnapshot(
  hotelId: string
): Promise<{ value: PublicStateResponse; cachedAt: number } | null> {
  if (!hotelId) return null;
  const key = `${hotelId}::public`;
  const db = await openOfflineDb();
  if (!db) {
    return (memoryFallbackSnapshots.get(key) as { value: PublicStateResponse; cachedAt: number }) ?? null;
  }
  try {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
    const row = await idbReq<
      { key: string; value: PublicStateResponse; cachedAt: number } | undefined
    >(tx.objectStore(STORE_SNAPSHOTS).get(key));
    return row ? { value: row.value, cachedAt: row.cachedAt } : null;
  } catch {
    return (memoryFallbackSnapshots.get(key) as { value: PublicStateResponse; cachedAt: number }) ?? null;
  }
}

export async function enqueueOperation(op: OfflineOperation): Promise<void> {
  memoryFallbackOutbox.set(op.id, op);
  const db = await openOfflineDb();
  if (!db) return;
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  await idbReq(tx.objectStore(STORE_OUTBOX).put(op));
}

export async function updateOperation(op: OfflineOperation): Promise<void> {
  await enqueueOperation(op);
}

export async function removeOperation(opId: string): Promise<void> {
  memoryFallbackOutbox.delete(opId);
  const db = await openOfflineDb();
  if (!db) return;
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  await idbReq(tx.objectStore(STORE_OUTBOX).delete(opId));
}

export async function listOperations(hotelId?: string): Promise<OfflineOperation[]> {
  const db = await openOfflineDb();
  let rows: OfflineOperation[];
  if (!db) {
    rows = Array.from(memoryFallbackOutbox.values());
  } else {
    try {
      const tx = db.transaction(STORE_OUTBOX, 'readonly');
      rows = await idbReq<OfflineOperation[]>(tx.objectStore(STORE_OUTBOX).getAll());
    } catch {
      rows = Array.from(memoryFallbackOutbox.values());
    }
  }
  const filtered = hotelId ? rows.filter((r) => r.hotelId === hotelId) : rows;
  return filtered.sort((a, b) => a.createdAt - b.createdAt);
}

export async function clearSyncedOperations(hotelId?: string): Promise<void> {
  const ops = await listOperations(hotelId);
  const syncedIds = ops.filter((op) => op.status === 'synced').map((op) => op.id);
  if (syncedIds.length === 0) return;
  for (const id of syncedIds) {
    memoryFallbackOutbox.delete(id);
  }
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    const store = tx.objectStore(STORE_OUTBOX);
    for (const id of syncedIds) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function saveOfflineMedia(rec: OfflineMediaRecord): Promise<void> {
  memoryFallbackMedia.set(rec.id, rec);
  const db = await openOfflineDb();
  if (!db) return;
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  await idbReq(tx.objectStore(STORE_MEDIA).put(rec));
}

export async function listUnsyncedMedia(hotelId?: string): Promise<OfflineMediaRecord[]> {
  const db = await openOfflineDb();
  let rows: OfflineMediaRecord[];
  if (!db) {
    rows = Array.from(memoryFallbackMedia.values());
  } else {
    try {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      rows = await idbReq<OfflineMediaRecord[]>(tx.objectStore(STORE_MEDIA).getAll());
    } catch {
      rows = Array.from(memoryFallbackMedia.values());
    }
  }
  return rows
    .filter((r) => !r.synced && (!hotelId || r.hotelId === hotelId))
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function deleteOfflineMedia(id: string): Promise<void> {
  memoryFallbackMedia.delete(id);
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    await idbReq(tx.objectStore(STORE_MEDIA).delete(id));
  } catch {
    // ignore
  }
}

export interface OfflineAuthCache {
  adminPasswordHash: string;
  employees: Array<{
    id: string;
    name: string;
    passwordHash: string;
    salary?: number;
    accessRole?: 'full' | 'reception' | 'housekeeping' | 'accountant';
  }>;
  licenseActive?: boolean;
  licenseExpiryDate?: string;
  ownerUid?: string;
  updatedAt: number;
}

export async function saveArchiveSnapshot<T>(hotelId: string, docs: T[]): Promise<void> {
  if (!hotelId) return;
  const key = `${hotelId}::archive`;
  const entry = { key, value: docs, cachedAt: Date.now() };
  const db = await openOfflineDb();
  if (!db) {
    memoryFallbackSnapshots.set(key, entry);
    return;
  }
  try {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
    await idbReq(tx.objectStore(STORE_SNAPSHOTS).put(entry));
    memoryFallbackSnapshots.delete(key);
  } catch {
    memoryFallbackSnapshots.set(key, entry);
  }
}

export async function loadArchiveSnapshot<T>(hotelId: string): Promise<T[] | null> {
  if (!hotelId) return null;
  const key = `${hotelId}::archive`;
  const db = await openOfflineDb();
  if (!db) {
    const mem = memoryFallbackSnapshots.get(key) as { value: T[] } | undefined;
    return mem ? mem.value : null;
  }
  try {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
    const row = await idbReq<{ key: string; value: T[]; cachedAt: number } | undefined>(
      tx.objectStore(STORE_SNAPSHOTS).get(key)
    );
    return row && Array.isArray(row.value) ? row.value : null;
  } catch {
    const mem = memoryFallbackSnapshots.get(key) as { value: T[] } | undefined;
    return mem ? mem.value : null;
  }
}

export async function saveOfflineAuthCache(hotelId: string, cache: OfflineAuthCache): Promise<void> {
  if (!hotelId) return;
  const key = `${hotelId}::auth_cache`;
  const entry = { key, value: cache, cachedAt: Date.now() };
  const db = await openOfflineDb();
  if (!db) {
    memoryFallbackSnapshots.set(key, entry);
    return;
  }
  try {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
    await idbReq(tx.objectStore(STORE_SNAPSHOTS).put(entry));
    memoryFallbackSnapshots.delete(key);
  } catch {
    memoryFallbackSnapshots.set(key, entry);
  }
}

export async function loadOfflineAuthCache(hotelId: string): Promise<OfflineAuthCache | null> {
  if (!hotelId) return null;
  const key = `${hotelId}::auth_cache`;
  const db = await openOfflineDb();
  if (!db) {
    const mem = memoryFallbackSnapshots.get(key) as { value: OfflineAuthCache } | undefined;
    return mem ? mem.value : null;
  }
  try {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
    const row = await idbReq<{ key: string; value: OfflineAuthCache; cachedAt: number } | undefined>(
      tx.objectStore(STORE_SNAPSHOTS).get(key)
    );
    return row ? row.value : null;
  } catch {
    const mem = memoryFallbackSnapshots.get(key) as { value: OfflineAuthCache } | undefined;
    return mem ? mem.value : null;
  }
}

