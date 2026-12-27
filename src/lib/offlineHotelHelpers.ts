import type { AppStateResponse, PublicStateResponse, RoomData } from '../types';
import {
  loadAppSnapshot,
  loadPublicSnapshot,
  listOperations,
  saveAppSnapshot,
  saveOfflineMedia,
  savePublicSnapshot,
} from './offlineDb';
import {
  applyPendingOpsToAppState,
  isNetworkErrorMessage,
  makeRoomConflictSnapshot,
  type OfflineOpType,
  type OfflineOperation,
  type RoomConflictSnapshot,
} from './offlineSyncCore';
import {
  getSyncDeviceId,
  initOfflineSyncEngine,
  markServerUnreachable,
  queueOfflineOperation,
  setOfflineSyncHotel,
} from './offlineSyncEngine';
import { generateSafeId } from './crypto';

export function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && !navigator.onLine;
}

export function shouldFallbackOffline(err: unknown): boolean {
  return isBrowserOffline() || isNetworkErrorMessage(err);
}

export async function cacheHotelAppState(hotelId: string, state: AppStateResponse): Promise<void> {
  if (!hotelId || state.isExpired) return;
  await saveAppSnapshot(hotelId, state);
}

export async function cacheHotelPublicState(
  hotelId: string,
  state: PublicStateResponse
): Promise<void> {
  if (!hotelId || state.isExpired) return;
  await savePublicSnapshot(hotelId, state);
}

export async function loadProjectedAppState(hotelId: string): Promise<AppStateResponse | null> {
  if (!hotelId) return null;
  const cached = await loadAppSnapshot(hotelId);
  if (!cached) return null;
  const ops = await listOperations(hotelId);
  return applyPendingOpsToAppState(cached.value, ops);
}

export async function loadCachedPublicState(hotelId: string): Promise<PublicStateResponse | null> {
  if (!hotelId) return null;
  const cached = await loadPublicSnapshot(hotelId);
  return cached ? cached.value : null;
}

export async function queueHotelMutation(params: {
  hotelId: string;
  type: OfflineOpType;
  label: string;
  target: string;
  actorName: string;
  actorRole: 'ADMIN' | 'EMP';
  payload: Record<string, unknown>;
  rooms?: ReadonlyArray<RoomData>;
  idempotencyKey?: string;
}): Promise<AppStateResponse> {
  await initOfflineSyncEngine();
  await setOfflineSyncHotel(params.hotelId);
  await markServerUnreachable();

  const deviceId = await getSyncDeviceId();
  const opId = generateSafeId('op');
  const idempotencyKey = params.idempotencyKey || opId;
  const now = Date.now();

  const baseSnapshots: Record<string, RoomConflictSnapshot> = {};
  if (params.rooms) {
    for (const r of params.rooms) {
      baseSnapshots[String(r.rowIndex)] = makeRoomConflictSnapshot(r);
    }
  }

  const op: OfflineOperation = {
    id: opId,
    idempotencyKey,
    hotelId: params.hotelId,
    deviceId,
    type: params.type,
    label: params.label,
    target: params.target,
    actorName: params.actorName,
    actorRole: params.actorRole,
    payload: params.payload,
    baseSnapshots,
    status: 'pending',
    attempts: 0,
    createdAt: now,
    updatedAt: now,
    nextRetryAt: now,
  };

  await queueOfflineOperation(op);

  const projected = await loadProjectedAppState(params.hotelId);
  if (!projected) {
    throw new Error('تم حفظ العملية محلياً للمزامنة لاحقاً. يرجى إعادة المحاولة عند توفر الاتصال.');
  }
  return projected;
}

export async function savePendingOfflineImage(
  hotelId: string,
  scope: 'public' | 'private',
  dataUrl: string
): Promise<string> {
  const localId = `local-media:${generateSafeId('lmed')}`;
  await saveOfflineMedia({
    id: localId,
    hotelId,
    scope,
    dataUrl,
    sizeBytes: dataUrl.length,
    synced: false,
    createdAt: Date.now(),
  });
  return localId;
}
