// Lightweight persistent IndexedDB cache for public hotel media (logos, carousel, room photos)
// Cuts repeat Firestore document reads & bandwidth dramatically across page reloads.

const DB_NAME = 'rtm_public_media_cache_v1';
const STORE_NAME = 'media';
const DB_VERSION = 1;
const MAX_PERSISTED_ITEMS = 120;
const TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

interface PersistedMediaRecord {
  key: string;
  value: string;
  ts: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('ts', 'ts', { unique: false });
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

export async function getPersistedPublicMedia(key: string): Promise<string> {
  if (!key) return '';
  try {
    const db = await openCacheDb();
    if (!db) return '';
    return await new Promise<string>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => {
          const rec = req.result as PersistedMediaRecord | undefined;
          if (!rec || typeof rec.value !== 'string' || !rec.value) {
            resolve('');
            return;
          }
          if (Date.now() - (rec.ts || 0) > TTL_MS) {
            resolve('');
            return;
          }
          resolve(rec.value);
        };
        req.onerror = () => resolve('');
      } catch {
        resolve('');
      }
    });
  } catch {
    return '';
  }
}

export async function setPersistedPublicMedia(key: string, value: string): Promise<void> {
  if (!key || !value || value.length > 500_000) return;
  try {
    const db = await openCacheDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const rec: PersistedMediaRecord = { key, value, ts: Date.now() };
        store.put(rec);

        // Opportunistic LRU pruning when store grows beyond cap
        const countReq = store.count();
        countReq.onsuccess = () => {
          const excess = countReq.result - MAX_PERSISTED_ITEMS;
          if (excess > 0) {
            const idx = store.index('ts');
            let removed = 0;
            const cursorReq = idx.openCursor();
            cursorReq.onsuccess = () => {
              const cursor = cursorReq.result;
              if (cursor && removed < excess) {
                cursor.delete();
                removed += 1;
                cursor.continue();
              }
            };
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // Ignore IDB quota/availability issues
  }
}

export async function deletePersistedPublicMedia(key: string): Promise<void> {
  if (!key) return;
  try {
    const db = await openCacheDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // ignore
  }
}
