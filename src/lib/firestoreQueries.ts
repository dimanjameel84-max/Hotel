import {
  documentId,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
  type CollectionReference,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';

export type PageCursor = QueryDocumentSnapshot<DocumentData> | null;

export interface PagedResult<T> {
  items: T[];
  lastDoc: PageCursor;
  hasMore: boolean;
  usedFallbackOrder: boolean;
}

export interface OrderedQueryOptions {
  ownerUid: string;
  orderField: string;
  orderDirection?: 'asc' | 'desc';
  pageSize: number;
  cursor?: PageCursor;
  extraFilters?: QueryConstraint[];
  sortFallback?: (a: DocumentData, b: DocumentData) => number;
}

const missingIndexCache = new Set<string>();

function isMissingIndexError(err: unknown): boolean {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
  return code === 'failed-precondition' || msg.includes('requires an index') || msg.includes('missing index');
}

/**
 * Runs an owner-scoped, ordered Firestore query with cursor-based pagination.
 * If the composite index is not yet created, logs a clear hint once and falls
 * back to an unordered query sorted in memory so the UI stays functional.
 */
export async function fetchOrderedPage<T>(
  colRef: CollectionReference<DocumentData>,
  indexKey: string,
  opts: OrderedQueryOptions
): Promise<PagedResult<T>> {
  const dir = opts.orderDirection || 'desc';
  const fetchLimit = Math.max(1, Math.min(opts.pageSize, 1000)) + 1;
  const filters = opts.extraFilters || [];

  if (!missingIndexCache.has(indexKey)) {
    try {
      const constraints: QueryConstraint[] = [
        where('ownerUid', '==', opts.ownerUid),
        ...filters,
        orderBy(opts.orderField, dir),
        orderBy(documentId(), dir),
      ];
      if (opts.cursor) {
        constraints.push(startAfter(opts.cursor));
      }
      constraints.push(limit(fetchLimit));

      const snap = await getDocs(query(colRef, ...constraints));
      const hasMore = snap.docs.length > opts.pageSize;
      const pageDocs = hasMore ? snap.docs.slice(0, opts.pageSize) : snap.docs;
      return {
        items: pageDocs.map((d) => d.data() as T),
        lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
        hasMore,
        usedFallbackOrder: false,
      };
    } catch (err) {
      if (!isMissingIndexError(err)) {
        throw err;
      }
      missingIndexCache.add(indexKey);
      console.warn(
        `[Firestore Index] Missing composite index for "${indexKey}" (ownerUid + ${opts.orderField} ${dir} + __name__). Using fallback order temporarily.`
      );
    }
  }

  // Graceful fallback when composite index has not been created yet
  const fallbackConstraints: QueryConstraint[] = [
    where('ownerUid', '==', opts.ownerUid),
    ...filters,
    limit(Math.min(Math.max(opts.pageSize * 2, 100), 300)),
  ];
  const snap = await getDocs(query(colRef, ...fallbackConstraints));
  const rawDocs = snap.docs.map((d) => d.data());
  if (opts.sortFallback) {
    rawDocs.sort(opts.sortFallback);
  }
  return {
    items: rawDocs.slice(0, opts.pageSize) as T[],
    lastDoc: null,
    hasMore: false,
    usedFallbackOrder: true,
  };
}

export interface OrderedSubscriptionOptions<T> {
  ownerUid: string;
  orderField: string;
  orderDirection?: 'asc' | 'desc';
  pageSize: number;
  extraFilters?: QueryConstraint[];
  sortFallback?: (a: DocumentData, b: DocumentData) => number;
  onData: (items: T[], lastDoc: PageCursor, hasMore: boolean, fromCache: boolean) => void;
  onError?: (err: unknown) => void;
}

/**
 * Attaches an owner-scoped, ordered real-time Firestore listener.
 * Automatically falls back to an unordered owner-scoped listener sorted in
 * memory when the composite index has not been created yet.
 */
export function subscribeOrderedCollection<T>(
  colRef: CollectionReference<DocumentData>,
  indexKey: string,
  opts: OrderedSubscriptionOptions<T>
): Unsubscribe {
  const dir = opts.orderDirection || 'desc';
  const fetchLimit = Math.max(1, Math.min(opts.pageSize, 1000)) + 1;
  const filters = opts.extraFilters || [];

  let disposed = false;
  let activeUnsub: Unsubscribe | null = null;

  const attachFallback = () => {
    if (disposed) return;
    if (activeUnsub) {
      activeUnsub();
      activeUnsub = null;
    }
    const fallbackConstraints: QueryConstraint[] = [
      where('ownerUid', '==', opts.ownerUid),
      ...filters,
      limit(Math.min(Math.max(opts.pageSize * 2, 100), 300)),
    ];
    activeUnsub = onSnapshot(
      query(colRef, ...fallbackConstraints),
      (snap) => {
        if (disposed) return;
        const rawDocs = snap.docs.map((d) => d.data());
        if (opts.sortFallback) {
          rawDocs.sort(opts.sortFallback);
        }
        opts.onData(rawDocs.slice(0, opts.pageSize) as T[], null, false, snap.metadata.fromCache);
      },
      (err) => {
        if (disposed) return;
        opts.onError?.(err);
      }
    );
  };

  if (missingIndexCache.has(indexKey)) {
    attachFallback();
  } else {
    const constraints: QueryConstraint[] = [
      where('ownerUid', '==', opts.ownerUid),
      ...filters,
      orderBy(opts.orderField, dir),
      orderBy(documentId(), dir),
      limit(fetchLimit),
    ];
    activeUnsub = onSnapshot(
      query(colRef, ...constraints),
      (snap) => {
        if (disposed) return;
        const hasMore = snap.docs.length > opts.pageSize;
        const pageDocs = hasMore ? snap.docs.slice(0, opts.pageSize) : snap.docs;
        opts.onData(
          pageDocs.map((d) => d.data() as T),
          pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
          hasMore,
          snap.metadata.fromCache
        );
      },
      (err) => {
        if (disposed) return;
        if (isMissingIndexError(err)) {
          missingIndexCache.add(indexKey);
          console.warn(
            `[Firestore Index] Missing composite index for "${indexKey}" (ownerUid + ${opts.orderField} ${dir} + __name__). Switching live listener to fallback order.`
          );
          attachFallback();
          return;
        }
        opts.onError?.(err);
      }
    );
  }

  return () => {
    disposed = true;
    if (activeUnsub) {
      activeUnsub();
      activeUnsub = null;
    }
  };
}

/**
 * Simple in-memory TTL cache for Firestore collections to prevent redundant
 * full-collection reads on every UI mutation.
 */
export class CollectionTtlCache<T> {
  private entry: {
    hotelId: string;
    ownerUid: string;
    fetchedAt: number;
    items: T[];
    lastDoc: PageCursor;
    hasMore: boolean;
  } | null = null;

  constructor(private readonly ttlMs: number) {}

  get(hotelId: string, ownerUid: string) {
    if (
      this.entry &&
      this.entry.hotelId === hotelId &&
      this.entry.ownerUid === ownerUid &&
      Date.now() - this.entry.fetchedAt < this.ttlMs
    ) {
      return this.entry;
    }
    return null;
  }

  set(hotelId: string, ownerUid: string, items: T[], lastDoc: PageCursor, hasMore: boolean) {
    this.entry = {
      hotelId,
      ownerUid,
      fetchedAt: Date.now(),
      items,
      lastDoc,
      hasMore,
    };
  }

  append(hotelId: string, ownerUid: string, moreItems: T[], lastDoc: PageCursor, hasMore: boolean) {
    if (!this.entry || this.entry.hotelId !== hotelId || this.entry.ownerUid !== ownerUid) {
      this.set(hotelId, ownerUid, moreItems, lastDoc, hasMore);
      return;
    }
    const existingIds = new Set(
      this.entry.items
        .map((it) => (it && typeof it === 'object' && 'id' in it ? String((it as { id: unknown }).id) : ''))
        .filter(Boolean)
    );
    const merged = [...this.entry.items];
    for (const item of moreItems) {
      const id = item && typeof item === 'object' && 'id' in item ? String((item as { id: unknown }).id) : '';
      if (!id || !existingIds.has(id)) {
        merged.push(item);
      }
    }
    this.entry = {
      hotelId,
      ownerUid,
      fetchedAt: Date.now(),
      items: merged,
      lastDoc,
      hasMore,
    };
  }

  invalidate() {
    this.entry = null;
  }
}

export function tsMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis?: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}
