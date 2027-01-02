import { probeServerReachability } from './firebase';
import {
  clearSyncedOperations,
  enqueueOperation,
  getMeta,
  getOrCreateDeviceId,
  listOperations,
  listUnsyncedMedia,
  deleteOfflineMedia,
  removeOperation,
  setMeta,
  updateOperation,
} from './offlineDb';
import {
  computeRetryDelayMs,
  deriveSyncVisualState,
  isDuplicateOperation,
  isNetworkErrorMessage,
  isPermanentAuthOrLicenseError,
  MAX_RETRY_ATTEMPTS,
  shouldRetryOp,
  type OfflineMediaRecord,
  type OfflineOperation,
  type OfflineSyncVisualState,
  type RoomConflictSnapshot,
} from './offlineSyncCore';

export interface OfflineSyncSnapshot {
  visualState: OfflineSyncVisualState;
  isOnline: boolean;
  serverReachable: boolean;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
  unsyncedMediaCount: number;
  deviceId: string;
  lastSyncAt: number | null;
  lastError: string;
  justSynced: boolean;
  syncReason: string;
  syncTotal: number;
  syncCompleted: number;
  operations: OfflineOperation[];
}

export class SyncConflictError extends Error {
  serverSnapshot: RoomConflictSnapshot | null;
  constructor(message: string, serverSnapshot: RoomConflictSnapshot | null = null) {
    super(message);
    this.name = 'SyncConflictError';
    this.serverSnapshot = serverSnapshot;
  }
}

export type OperationExecutor = (
  op: OfflineOperation,
  mediaRefMap?: Record<string, string>
) => Promise<void>;
export type MediaUploader = (rec: OfflineMediaRecord) => Promise<string>;
export type AfterSyncCallback = (hotelId: string, syncedCount: number) => Promise<void> | void;
export type ReconnectCallback = (hotelId: string) => Promise<void> | void;

const listeners = new Set<(state: OfflineSyncSnapshot) => void>();
let activeHotelId = '';
let executor: OperationExecutor | null = null;
let mediaUploader: MediaUploader | null = null;
let afterSyncCallback: AfterSyncCallback | null = null;
let reconnectCallback: ReconnectCallback | null = null;

let isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
let serverReachable = isOnline;
let isSyncing = false;
let justSynced = false;
let justSyncedTimer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let periodicTimer: ReturnType<typeof setInterval> | null = null;
let initialized = false;
let deviceId = '';
let lastSyncAt: number | null = null;
let lastError = '';
let syncReason = '';
let syncTotal = 0;
let syncCompleted = 0;
let operations: OfflineOperation[] = [];
let unsyncedMediaCount = 0;

function getCurrentSnapshot(): OfflineSyncSnapshot {
  const pendingCount = operations.filter((o) => o.status === 'pending' || o.status === 'syncing').length;
  const failedCount = operations.filter((o) => o.status === 'failed').length;
  const conflictCount = operations.filter((o) => o.status === 'conflict').length;

  return {
    visualState: deriveSyncVisualState({
      isOnline: isOnline && serverReachable,
      isSyncing,
      pendingCount,
      failedCount,
      conflictCount,
      justSynced,
    }),
    isOnline,
    serverReachable,
    isSyncing,
    pendingCount,
    failedCount,
    conflictCount,
    unsyncedMediaCount,
    deviceId,
    lastSyncAt,
    lastError,
    justSynced,
    syncReason,
    syncTotal,
    syncCompleted,
    operations: [...operations].sort((a, b) => b.createdAt - a.createdAt),
  };
}

function emit(): void {
  const snap = getCurrentSnapshot();
  for (const listener of listeners) {
    try {
      listener(snap);
    } catch {
      // ignore listener errors
    }
  }
}

let onOnlineHandler: (() => void) | null = null;
let onOfflineHandler: (() => void) | null = null;
let onVisibilityHandler: (() => void) | null = null;

function markJustSynced(): void {
  justSynced = true;
  if (justSyncedTimer) clearTimeout(justSyncedTimer);
  justSyncedTimer = setTimeout(() => {
    justSyncedTimer = null;
    justSynced = false;
    emit();
  }, 5000);
}

function scheduleRetry(delayMs: number): void {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void triggerSync('retry');
  }, Math.max(1500, delayMs));
}

export function subscribeOfflineSync(listener: (state: OfflineSyncSnapshot) => void): () => void {
  listeners.add(listener);
  listener(getCurrentSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function registerOfflineSyncHandlers(handlers: {
  executeOp: OperationExecutor;
  uploadMedia?: MediaUploader;
  onAfterSync?: AfterSyncCallback;
  onReconnect?: ReconnectCallback;
}): void {
  executor = handlers.executeOp;
  mediaUploader = handlers.uploadMedia || null;
  afterSyncCallback = handlers.onAfterSync || null;
  reconnectCallback = handlers.onReconnect || null;
}

export async function setOfflineSyncHotel(hotelId: string): Promise<void> {
  activeHotelId = hotelId || '';
  await refreshOperations();
}

export async function refreshOperations(options?: { skipMedia?: boolean }): Promise<OfflineOperation[]> {
  operations = activeHotelId ? await listOperations(activeHotelId) : await listOperations();
  if (!options?.skipMedia) {
    const media = activeHotelId ? await listUnsyncedMedia(activeHotelId) : [];
    unsyncedMediaCount = media.length;
  }
  emit();
  return operations;
}

export async function initOfflineSyncEngine(): Promise<void> {
  if (initialized) return;
  initialized = true;
  deviceId = await getOrCreateDeviceId();
  lastSyncAt = (await getMeta<number>('lastSyncAt')) || null;
  await refreshOperations();

  if (typeof window !== 'undefined') {
    onOnlineHandler = () => {
      isOnline = true;
      emit();
      if (reconnectCallback && activeHotelId) {
        void Promise.resolve(reconnectCallback(activeHotelId)).catch(() => {});
      }
      void triggerSync('browser-online');
    };
    onOfflineHandler = () => {
      isOnline = false;
      serverReachable = false;
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      emit();
    };
    // Trigger automatic sync immediately when tab returns to foreground with retryable work
    onVisibilityHandler = () => {
      if (document.visibilityState !== 'visible') return;
      if (reconnectCallback && activeHotelId && typeof navigator !== 'undefined' && navigator.onLine) {
        void Promise.resolve(reconnectCallback(activeHotelId)).catch(() => {});
      }
      const now = Date.now();
      const hasWork =
        operations.some((o) => shouldRetryOp(o, now)) || unsyncedMediaCount > 0;
      if (hasWork && typeof navigator !== 'undefined' && navigator.onLine && !isSyncing) {
        void triggerSync('visibility-online');
      }
    };
    window.addEventListener('online', onOnlineHandler);
    window.addEventListener('offline', onOfflineHandler);
    document.addEventListener('visibilitychange', onVisibilityHandler);
    // Check server reachability periodically when tab is visible and retryable work exists
    periodicTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      const hasWork =
        operations.some((o) => shouldRetryOp(o, now)) || unsyncedMediaCount > 0;
      if (hasWork && typeof navigator !== 'undefined' && navigator.onLine && !isSyncing) {
        void triggerSync('periodic');
      }
    }, 10000);
  }
}

export async function getSyncDeviceId(): Promise<string> {
  if (!deviceId) {
    deviceId = await getOrCreateDeviceId();
  }
  return deviceId;
}

export async function queueOfflineOperation(op: OfflineOperation): Promise<boolean> {
  const existing = await listOperations(op.hotelId);
  if (isDuplicateOperation(existing, op.idempotencyKey)) {
    return false;
  }
  await enqueueOperation(op);
  await refreshOperations();
  return true;
}

export async function markServerUnreachable(): Promise<void> {
  if (!serverReachable) return;
  serverReachable = false;
  emit();
}

export async function markServerReachable(): Promise<void> {
  const wasUnreachable = !serverReachable;
  const nextOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  if (!wasUnreachable && isOnline === nextOnline) return;
  serverReachable = true;
  isOnline = nextOnline;
  emit();
  if (wasUnreachable) {
    void triggerSync('reachability-restored');
  }
}

export async function triggerSync(_reason = 'manual'): Promise<{
  syncedCount: number;
  conflictCount: number;
  failedCount: number;
  reachable: boolean;
}> {
  if (isSyncing) {
    return { syncedCount: 0, conflictCount: 0, failedCount: 0, reachable: serverReachable };
  }
  if (!executor) {
    return { syncedCount: 0, conflictCount: 0, failedCount: 0, reachable: serverReachable };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    isOnline = false;
    serverReachable = false;
    emit();
    return { syncedCount: 0, conflictCount: 0, failedCount: 0, reachable: false };
  }

  // Always verify actual server reachability before flushing the queue
  const reachable = await probeServerReachability(activeHotelId || undefined);
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  serverReachable = reachable;
  if (!reachable) {
    emit();
    return { syncedCount: 0, conflictCount: 0, failedCount: 0, reachable: false };
  }

  await refreshOperations();
  const now = Date.now();
  const pendingOps = operations
    .filter((o) => (!activeHotelId || o.hotelId === activeHotelId) && shouldRetryOp(o, now))
    .sort((a, b) => a.createdAt - b.createdAt);
  const unsyncedMedia = mediaUploader && activeHotelId ? await listUnsyncedMedia(activeHotelId) : [];

  if (pendingOps.length === 0 && unsyncedMedia.length === 0) {
    emit();
    return { syncedCount: 0, conflictCount: 0, failedCount: 0, reachable: true };
  }

  isSyncing = true;
  syncReason = _reason;
  syncTotal = pendingOps.length + unsyncedMedia.length;
  syncCompleted = 0;
  lastError = '';
  emit();

  let syncedCount = 0;
  let conflictCount = 0;
  let failedCount = 0;
  let stopDueToNetwork = false;
  let nextRetryDelay = 0;
  const persistedMediaMap = (await getMeta<Record<string, string>>('uploadedMediaMap')) || {};
  const mediaRefMap: Record<string, string> = { ...persistedMediaMap };

  try {
    // 1. Sync pending media files independently first
    if (mediaUploader && unsyncedMedia.length > 0) {
      for (const rec of unsyncedMedia) {
        try {
          const remoteRef = await mediaUploader(rec);
          if (remoteRef) {
            mediaRefMap[rec.id] = remoteRef;
            await setMeta('uploadedMediaMap', mediaRefMap);
          }
          await deleteOfflineMedia(rec.id);
          syncedCount += 1;
        } catch (err) {
          if (isNetworkErrorMessage(err)) {
            serverReachable = false;
            stopDueToNetwork = true;
            break;
          }
          lastError = err instanceof Error ? err.message : String(err);
        } finally {
          if (!stopDueToNetwork) {
            syncCompleted = Math.min(syncTotal, syncCompleted + 1);
            emit();
          }
        }
      }
    }

    // 2. Replay queued operations sequentially in chronological order
    if (!stopDueToNetwork) {
      for (const op of pendingOps) {
        const currentOp: OfflineOperation = {
          ...op,
          status: 'syncing',
          updatedAt: Date.now(),
        };
        await updateOperation(currentOp);
        operations = operations.map((item) => (item.id === currentOp.id ? currentOp : item));
        emit();

        try {
          await executor(currentOp, mediaRefMap);
          await updateOperation({
            ...currentOp,
            status: 'synced',
            syncedAt: Date.now(),
            updatedAt: Date.now(),
            lastError: undefined,
          });
          syncedCount += 1;
        } catch (err) {
          if (err instanceof SyncConflictError) {
            conflictCount += 1;
            lastError = err.message;
            await updateOperation({
              ...currentOp,
              status: 'conflict',
              updatedAt: Date.now(),
              conflictReason: err.message,
              serverSnapshot: err.serverSnapshot,
              lastError: err.message,
            });
            continue;
          }

          if (isPermanentAuthOrLicenseError(err)) {
            failedCount += 1;
            const msg = err instanceof Error ? err.message : String(err);
            lastError = msg;
            await updateOperation({
              ...currentOp,
              status: 'failed',
              attempts: MAX_RETRY_ATTEMPTS,
              updatedAt: Date.now(),
              lastError: msg,
            });
            // Stop flushing remaining ops if session/license expired
            break;
          }

          const attempts = op.attempts + 1;
          const delay = computeRetryDelayMs(attempts);
          const msg = err instanceof Error ? err.message : String(err);
          failedCount += 1;
          lastError = msg;
          await updateOperation({
            ...currentOp,
            status: 'failed',
            attempts,
            updatedAt: Date.now(),
            nextRetryAt: Date.now() + delay,
            lastError: msg,
          });

          if (isNetworkErrorMessage(err)) {
            serverReachable = false;
            stopDueToNetwork = true;
            nextRetryDelay = delay;
            break;
          }
          if (attempts < MAX_RETRY_ATTEMPTS && (nextRetryDelay === 0 || delay < nextRetryDelay)) {
            nextRetryDelay = delay;
          }
        } finally {
          if (!stopDueToNetwork) {
            syncCompleted = Math.min(syncTotal, syncCompleted + 1);
            emit();
          }
        }
      }
    }

    if (syncedCount > 0) {
      lastSyncAt = Date.now();
      await setMeta('lastSyncAt', lastSyncAt);
      await clearSyncedOperations(activeHotelId || undefined);
      if (afterSyncCallback && activeHotelId) {
        try {
          await afterSyncCallback(activeHotelId, syncedCount);
        } catch {
          // ignore refresh callback errors after successful commit
        }
      }
      markJustSynced();
    }
  } finally {
    isSyncing = false;
    syncReason = '';
    syncTotal = 0;
    syncCompleted = 0;
    await refreshOperations();
    if (nextRetryDelay > 0 && !stopDueToNetwork) {
      scheduleRetry(nextRetryDelay);
    } else if (stopDueToNetwork) {
      scheduleRetry(nextRetryDelay || 10000);
    }
  }

  return { syncedCount, conflictCount, failedCount, reachable: serverReachable };
}

export async function retryOfflineOperation(opId: string): Promise<void> {
  const ops = await listOperations();
  const target = ops.find((o) => o.id === opId);
  if (!target) return;
  await updateOperation({
    ...target,
    status: 'pending',
    attempts: 0,
    nextRetryAt: 0,
    lastError: undefined,
    conflictReason: undefined,
    updatedAt: Date.now(),
  });
  await refreshOperations();
  void triggerSync('manual-retry');
}

export async function resolveConflictKeepServer(opId: string): Promise<void> {
  await removeOperation(opId);
  await refreshOperations();
  if (afterSyncCallback && activeHotelId && serverReachable) {
    try {
      await afterSyncCallback(activeHotelId, 0);
    } catch {
      // ignore
    }
  }
}

export function disposeOfflineSyncEngine(): void {
  if (retryTimer) clearTimeout(retryTimer);
  if (periodicTimer) clearInterval(periodicTimer);
  if (justSyncedTimer) clearTimeout(justSyncedTimer);
  if (typeof window !== 'undefined') {
    if (onOnlineHandler) window.removeEventListener('online', onOnlineHandler);
    if (onOfflineHandler) window.removeEventListener('offline', onOfflineHandler);
    if (onVisibilityHandler) document.removeEventListener('visibilitychange', onVisibilityHandler);
  }
  onOnlineHandler = null;
  onOfflineHandler = null;
  onVisibilityHandler = null;
  retryTimer = null;
  periodicTimer = null;
  justSyncedTimer = null;
  initialized = false;
}
