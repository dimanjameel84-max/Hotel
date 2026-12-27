import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, isFirebaseConfigured, OperationType } from './firebase';
import type {
  GuestPassRecord,
  ServiceRequestCategory,
  ServiceRequestPriority,
  ServiceRequestRecord,
  ServiceRequestStatus,
} from '../types';

const PASS_FIRST_DIGITS = '123456789';
const PASS_DIGITS = '0123456789';
const ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
const GUEST_SESSION_KEY_PREFIX = 'rtm_guest_service_pass_v1_';

export const SERVICE_REQUEST_CATEGORIES: ServiceRequestCategory[] = [
  'cleaning',
  'towels',
  'water',
  'maintenance',
  'food',
  'checkout',
  'other',
];

function sanitizeIdPart(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);
}

export function normalizePassCode(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

export function buildPassId(roomNumber: string, passCode: string): string {
  const roomPart = sanitizeIdPart(roomNumber) || 'RM';
  const codePart = normalizePassCode(passCode);
  return `p_${roomPart}_${codePart}`;
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytes;
}

export function generatePassCode(length = 4): string {
  const bytes = randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i++) {
    if (i === 0) {
      code += PASS_FIRST_DIGITS[bytes[i] % PASS_FIRST_DIGITS.length];
    } else {
      code += PASS_DIGITS[bytes[i] % PASS_DIGITS.length];
    }
  }
  return code;
}

function generateRequestId(): string {
  const bytes = randomBytes(8);
  let rand = '';
  for (let i = 0; i < bytes.length; i++) {
    rand += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  }
  return `sr_${Date.now().toString(36)}_${rand}`;
}

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis?: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function cleanText(val: unknown, maxLen: number): string {
  return String(val || '')
    .replace(/\r/g, '')
    .trim()
    .slice(0, maxLen);
}

function mapGuestPassDoc(id: string, data: Record<string, unknown>): GuestPassRecord {
  return {
    id,
    roomId: String(data.roomId || ''),
    roomNumber: String(data.roomNumber || ''),
    passCode: String(data.passCode || ''),
    active: Boolean(data.active),
    ownerUid: String(data.ownerUid || ''),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

function mapServiceRequestDoc(id: string, data: Record<string, unknown>): ServiceRequestRecord {
  const sender = data.sender === 'staff' ? 'staff' : 'guest';
  const catRaw = String(data.category || 'other') as ServiceRequestCategory;
  const category: ServiceRequestCategory = SERVICE_REQUEST_CATEGORIES.includes(catRaw)
    ? catRaw
    : 'other';
  const priority: ServiceRequestPriority = data.priority === 'urgent' ? 'urgent' : 'normal';
  const statusRaw = String(data.status || 'pending');
  const status: ServiceRequestStatus =
    statusRaw === 'in_progress' || statusRaw === 'done' || statusRaw === 'cancelled'
      ? statusRaw
      : 'pending';

  return {
    id,
    passId: String(data.passId || ''),
    roomId: String(data.roomId || ''),
    roomNumber: String(data.roomNumber || ''),
    sender,
    category,
    title: String(data.title || ''),
    details: String(data.details || ''),
    priority,
    status,
    staffReply: String(data.staffReply || ''),
    handledBy: String(data.handledBy || ''),
    staffRead: Boolean(data.staffRead),
    guestReadReply: Boolean(data.guestReadReply),
    ownerUid: String(data.ownerUid || ''),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

async function resolveOwnerUid(hotelId: string): Promise<string> {
  const path = `hotels/${hotelId}`;
  try {
    const rootSnap = await getDoc(doc(db, 'hotels', hotelId));
    if (!rootSnap.exists()) return hotelId;
    return String(rootSnap.data()?.ownerUid || hotelId);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

function normalizeRoomNumberList(list: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const clean = cleanText(raw, 30).toUpperCase();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 300) break;
  }
  out.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  return out;
}

export async function fetchServiceRoomNumbers(hotelId: string): Promise<string[]> {
  if (!isFirebaseConfigured || !db || !hotelId) return [];
  try {
    const snap = await getDoc(doc(db, 'hotels', hotelId, 'config', 'public'));
    if (!snap.exists()) return [];
    const raw = snap.data()?.serviceRoomNumbers;
    if (!Array.isArray(raw)) return [];
    return normalizeRoomNumberList(raw);
  } catch {
    return [];
  }
}

export async function syncServiceRoomNumbers(
  hotelId: string,
  roomNumbers: string[]
): Promise<void> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser || !hotelId) return;
  const normalized = normalizeRoomNumberList(roomNumbers);
  if (normalized.length === 0) return;
  try {
    const ref = doc(db, 'hotels', hotelId, 'config', 'public');
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const existingRaw = snap.data()?.serviceRoomNumbers;
    const existing = Array.isArray(existingRaw) ? normalizeRoomNumberList(existingRaw) : [];
    const isSame =
      existing.length === normalized.length &&
      existing.every((val, idx) => val === normalized[idx]);
    if (isSame) return;
    await updateDoc(ref, {
      serviceRoomNumbers: normalized,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking sync of dropdown list
  }
}

export function saveGuestPassSession(hotelId: string, pass: GuestPassRecord): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      `${GUEST_SESSION_KEY_PREFIX}${hotelId}`,
      JSON.stringify({
        id: pass.id,
        roomId: pass.roomId,
        roomNumber: pass.roomNumber,
        passCode: pass.passCode,
      })
    );
  } catch {
    // ignore storage limits
  }
}

export function readGuestPassSession(
  hotelId: string
): { id: string; roomId: string; roomNumber: string; passCode: string } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${GUEST_SESSION_KEY_PREFIX}${hotelId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      id?: string;
      roomId?: string;
      roomNumber?: string;
      passCode?: string;
    };
    if (!parsed?.id || !parsed?.roomNumber) return null;
    return {
      id: String(parsed.id),
      roomId: String(parsed.roomId || ''),
      roomNumber: String(parsed.roomNumber),
      passCode: String(parsed.passCode || ''),
    };
  } catch {
    return null;
  }
}

export function clearGuestPassSession(hotelId: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(`${GUEST_SESSION_KEY_PREFIX}${hotelId}`);
  } catch {
    // ignore storage limits
  }
}

export async function getActiveGuestPassForRoom(
  hotelId: string,
  roomId: string
): Promise<GuestPassRecord | null> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser || !hotelId || !roomId) return null;
  const colPath = `hotels/${hotelId}/guest_passes`;
  try {
    const ownerUid = await resolveOwnerUid(hotelId);
    const q = query(
      collection(db, 'hotels', hotelId, 'guest_passes'),
      where('ownerUid', '==', ownerUid),
      where('roomId', '==', roomId),
      where('active', '==', true),
      limit(5)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const list = snap.docs.map((d) => mapGuestPassDoc(d.id, d.data() as Record<string, unknown>));
    list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return list[0] || null;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function createOrRotateGuestPass(
  hotelId: string,
  roomId: string,
  roomNumber: string,
  deactivateExisting = true
): Promise<GuestPassRecord> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) {
    throw new Error('يجب تسجيل الدخول بحساب Google أولاً.');
  }
  const ownerUid = await resolveOwnerUid(hotelId);
  const cleanRoomNum = cleanText(roomNumber, 30);
  const batch = writeBatch(db);
  const existingCodes = new Set<string>();
  let prevDocs: Array<{ id: string; ref: ReturnType<typeof doc> }> = [];

  if (deactivateExisting) {
    const prevQ = query(
      collection(db, 'hotels', hotelId, 'guest_passes'),
      where('ownerUid', '==', ownerUid),
      where('roomId', '==', roomId),
      where('active', '==', true),
      limit(10)
    );
    try {
      const prevSnap = await getDocs(prevQ);
      prevDocs = prevSnap.docs.map((d) => {
        const c = String(d.data()?.passCode || '').trim().toUpperCase();
        if (c) existingCodes.add(c);
        return { id: d.id, ref: d.ref };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `hotels/${hotelId}/guest_passes`);
    }
  }

  let passCode = generatePassCode(4);
  for (let attempt = 0; attempt < 5 && existingCodes.has(passCode); attempt++) {
    passCode = generatePassCode(4);
  }
  const passId = buildPassId(roomNumber, passCode);

  if (deactivateExisting) {
    prevDocs.forEach((d) => {
      if (d.id !== passId) {
        batch.update(d.ref, {
          active: false,
          roomNumber: cleanRoomNum,
          updatedAt: serverTimestamp(),
        });
      }
    });
  }

  const newRef = doc(db, 'hotels', hotelId, 'guest_passes', passId);
  batch.set(newRef, {
    id: passId,
    roomId,
    roomNumber: cleanRoomNum,
    passCode,
    active: true,
    ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hotels/${hotelId}/guest_passes/${passId}`);
  }

  const now = Date.now();
  return {
    id: passId,
    roomId,
    roomNumber: cleanRoomNum,
    passCode,
    active: true,
    ownerUid,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function getOrCreateGuestPassForRoom(
  hotelId: string,
  roomId: string,
  roomNumber: string
): Promise<GuestPassRecord> {
  const existing = await getActiveGuestPassForRoom(hotelId, roomId);
  if (existing) return existing;
  return createOrRotateGuestPass(hotelId, roomId, roomNumber, false);
}

export async function deactivateRoomGuestPasses(hotelId: string, roomId: string): Promise<void> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser || !hotelId || !roomId) return;
  try {
    const ownerUid = await resolveOwnerUid(hotelId);
    const q = query(
      collection(db, 'hotels', hotelId, 'guest_passes'),
      where('ownerUid', '==', ownerUid),
      where('roomId', '==', roomId),
      where('active', '==', true),
      limit(10)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => {
        batch.update(d.ref, {
          active: false,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }

    // Auto-close lingering open service requests for this room on checkout
    try {
      const reqQ = query(
        collection(db, 'hotels', hotelId, 'service_requests'),
        where('ownerUid', '==', ownerUid),
        where('roomId', '==', roomId),
        limit(30)
      );
      const reqSnap = await getDocs(reqQ);
      const openDocs = reqSnap.docs.filter((d) => {
        const st = String(d.data()?.status || '');
        return st === 'pending' || st === 'in_progress';
      });
      if (openDocs.length > 0) {
        const closeBatch = writeBatch(db);
        openDocs.forEach((d) => {
          const data = d.data();
          const passId = String(data?.passId || '').trim();
          const closePayload = {
            status: 'done' as const,
            staffRead: true,
            guestReadReply: true,
            updatedAt: serverTimestamp(),
          };
          closeBatch.update(d.ref, closePayload);
          if (passId) {
            closeBatch.update(
              doc(db, 'hotels', hotelId, 'guest_passes', passId, 'tickets', d.id),
              closePayload
            );
          }
        });
        await closeBatch.commit();
      }
    } catch {
      // Non-blocking cleanup of open requests
    }
  } catch {
    // Non-blocking during checkout
  }
}

export async function verifyGuestPassById(
  hotelId: string,
  passId: string
): Promise<GuestPassRecord | null> {
  if (!isFirebaseConfigured || !db || !hotelId || !passId) return null;
  const cleanPassId = String(passId || '').trim();
  if (!/^[a-zA-Z0-9_-]+$/.test(cleanPassId)) return null;
  try {
    const snap = await getDoc(doc(db, 'hotels', hotelId, 'guest_passes', cleanPassId));
    if (!snap.exists()) return null;
    const rec = mapGuestPassDoc(snap.id, snap.data() as Record<string, unknown>);
    return rec.active ? rec : null;
  } catch {
    return null;
  }
}

export async function verifyGuestPassByRoomAndCode(
  hotelId: string,
  roomNumber: string,
  passCode: string
): Promise<GuestPassRecord | null> {
  const normalizedCode = normalizePassCode(passCode);
  if (normalizedCode.length < 4) return null;
  const passId = buildPassId(roomNumber, normalizedCode);
  return verifyGuestPassById(hotelId, passId);
}

export function subscribeStaffServiceRequests(
  hotelId: string,
  onData: (items: ServiceRequestRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db || !auth?.currentUser || !hotelId) {
    return () => undefined;
  }
  const colPath = `hotels/${hotelId}/service_requests`;
  let cancelled = false;
  let innerUnsub: Unsubscribe | null = null;

  resolveOwnerUid(hotelId)
    .then((ownerUid) => {
      if (cancelled) return;
      const q = query(
        collection(db, 'hotels', hotelId, 'service_requests'),
        where('ownerUid', '==', ownerUid),
        orderBy('createdAt', 'desc'),
        limit(35)
      );
      innerUnsub = onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((d) =>
            mapServiceRequestDoc(d.id, d.data() as Record<string, unknown>)
          );
          onData(items);
        },
        (error) => {
          if (onError) onError(error);
          else {
            try {
              handleFirestoreError(error, OperationType.LIST, colPath);
            } catch {
              // handled gracefully
            }
          }
        }
      );
    })
    .catch((err) => {
      if (onError) onError(err);
    });

  return () => {
    cancelled = true;
    if (innerUnsub) innerUnsub();
  };
}

export async function cleanupOldServiceRequests(
  hotelId: string,
  daysOld = 30
): Promise<number> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser || !hotelId) return 0;
  const safeDays = Math.max(1, Math.min(365, Math.floor(Number(daysOld) || 30)));
  const cutoffMs = Date.now() - safeDays * 86400000;
  const ownerUid = await resolveOwnerUid(hotelId);
  const q = query(
    collection(db, 'hotels', hotelId, 'service_requests'),
    where('ownerUid', '==', ownerUid),
    limit(200)
  );
  const snap = await getDocs(q);
  const targets = snap.docs.filter((d) => {
    const rec = mapServiceRequestDoc(d.id, d.data() as Record<string, unknown>);
    return (
      (rec.status === 'done' || rec.status === 'cancelled') &&
      rec.createdAtMs > 0 &&
      rec.createdAtMs < cutoffMs
    );
  });
  if (targets.length === 0) return 0;

  let deleted = 0;
  const chunkSize = 100;
  for (let i = 0; i < targets.length; i += chunkSize) {
    const chunk = targets.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const d of chunk) {
      const data = d.data() as Record<string, unknown>;
      const passId = String(data.passId || '').trim();
      batch.delete(d.ref);
      if (passId && /^[a-zA-Z0-9_-]+$/.test(passId)) {
        batch.delete(doc(db, 'hotels', hotelId, 'guest_passes', passId, 'tickets', d.id));
      }
      deleted++;
    }
    await batch.commit();
  }
  return deleted;
}

export function subscribeGuestTickets(
  hotelId: string,
  passId: string,
  onData: (items: ServiceRequestRecord[]) => void,
  onPassInactive?: () => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db || !hotelId || !passId) {
    return () => undefined;
  }
  const q = query(
    collection(db, 'hotels', hotelId, 'guest_passes', passId, 'tickets'),
    where('passId', '==', passId),
    orderBy('createdAt', 'desc'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        mapServiceRequestDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(items);
    },
    (error) => {
      const msg = String(error instanceof Error ? error.message : error || '').toLowerCase();
      if (msg.includes('permission') && onPassInactive) {
        onPassInactive();
      }
    }
  );
}

export async function submitGuestServiceRequest(params: {
  hotelId: string;
  pass: GuestPassRecord;
  category: ServiceRequestCategory;
  title: string;
  details: string;
  priority: ServiceRequestPriority;
}): Promise<string> {
  const { hotelId, pass, category, priority } = params;
  if (!isFirebaseConfigured || !db) {
    throw new Error('الخدمة غير متوفرة حالياً.');
  }
  const title = cleanText(params.title, 80);
  const details = cleanText(params.details, 400);
  if (!title) {
    throw new Error('يرجى اختيار نوع الطلب أو كتابة عنوان قصير.');
  }

  const requestId = generateRequestId();
  const payload = {
    id: requestId,
    passId: pass.id,
    roomId: pass.roomId,
    roomNumber: cleanText(pass.roomNumber, 30),
    sender: 'guest',
    category,
    title,
    details,
    priority,
    status: 'pending',
    staffReply: '',
    handledBy: '',
    staffRead: false,
    guestReadReply: true,
    ownerUid: pass.ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'hotels', hotelId, 'guest_passes', pass.id, 'tickets', requestId), payload);
  batch.set(doc(db, 'hotels', hotelId, 'service_requests', requestId), payload);
  await batch.commit();
  return requestId;
}

export async function cancelGuestServiceRequest(
  hotelId: string,
  passId: string,
  requestId: string
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const batch = writeBatch(db);
  const updateData = {
    status: 'cancelled',
    updatedAt: serverTimestamp(),
  };
  batch.update(doc(db, 'hotels', hotelId, 'guest_passes', passId, 'tickets', requestId), updateData);
  batch.update(doc(db, 'hotels', hotelId, 'service_requests', requestId), updateData);
  await batch.commit();
}

export async function markGuestTicketReplyRead(
  hotelId: string,
  passId: string,
  requestId: string
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  try {
    await updateDoc(
      doc(db, 'hotels', hotelId, 'guest_passes', passId, 'tickets', requestId),
      {
        guestReadReply: true,
        updatedAt: serverTimestamp(),
      }
    );
  } catch {
    // Non-blocking read marker
  }
}

export async function sendStaffNotificationToRoom(params: {
  hotelId: string;
  pass: GuestPassRecord;
  title: string;
  details: string;
  handledBy: string;
  priority?: ServiceRequestPriority;
}): Promise<string> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) {
    throw new Error('يجب تسجيل الدخول بحساب Google أولاً.');
  }
  const { hotelId, pass, priority = 'normal' } = params;
  const title = cleanText(params.title, 80);
  const details = cleanText(params.details, 400);
  const handledBy = cleanText(params.handledBy, 80);
  if (!title) throw new Error('يرجى كتابة نص الإشعار.');

  const requestId = generateRequestId();
  const payload = {
    id: requestId,
    passId: pass.id,
    roomId: pass.roomId,
    roomNumber: cleanText(pass.roomNumber, 30),
    sender: 'staff',
    category: 'other',
    title,
    details,
    priority,
    status: 'done',
    staffReply: details || title,
    handledBy,
    staffRead: true,
    guestReadReply: false,
    ownerUid: pass.ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'hotels', hotelId, 'guest_passes', pass.id, 'tickets', requestId), payload);
  batch.set(doc(db, 'hotels', hotelId, 'service_requests', requestId), payload);
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hotels/${hotelId}/service_requests/${requestId}`);
  }
  return requestId;
}

export async function updateServiceRequestStatusAndReply(params: {
  hotelId: string;
  request: ServiceRequestRecord;
  status?: ServiceRequestStatus;
  staffReply?: string;
  handledBy: string;
}): Promise<void> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) {
    throw new Error('يجب تسجيل الدخول بحساب Google أولاً.');
  }
  const { hotelId, request } = params;
  const nextStatus = params.status ?? request.status;
  const nextReply =
    params.staffReply !== undefined ? cleanText(params.staffReply, 300) : request.staffReply;
  const handledBy = cleanText(params.handledBy, 80) || request.handledBy;

  const updatePayload = {
    status: nextStatus,
    staffReply: nextReply,
    handledBy,
    staffRead: true,
    guestReadReply: false,
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'hotels', hotelId, 'service_requests', request.id), updatePayload);
  batch.update(
    doc(db, 'hotels', hotelId, 'guest_passes', request.passId, 'tickets', request.id),
    updatePayload
  );
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `hotels/${hotelId}/service_requests/${request.id}`);
  }
}

export async function markStaffRequestRead(
  hotelId: string,
  request: ServiceRequestRecord
): Promise<void> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser || request.staffRead) return;
  try {
    const batch = writeBatch(db);
    const updatePayload = {
      staffRead: true,
      updatedAt: serverTimestamp(),
    };
    batch.update(doc(db, 'hotels', hotelId, 'service_requests', request.id), updatePayload);
    batch.update(
      doc(db, 'hotels', hotelId, 'guest_passes', request.passId, 'tickets', request.id),
      updatePayload
    );
    await batch.commit();
  } catch {
    // Non-blocking read marker
  }
}
