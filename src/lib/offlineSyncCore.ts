import type { AppStateResponse, ExpenseRecord, HrEntry, RoomData, VoucherRecord } from '../types';

export type OfflineOpType =
  | 'setRoomCleaningDone'
  | 'setRoomMaintenance'
  | 'saveRoomBooking'
  | 'saveAdvanceReservation'
  | 'cancelAdvanceReservation'
  | 'transferRoomReservation'
  | 'settleAndCheckoutRoom'
  | 'transferOccupiedGuest'
  | 'checkoutCompanyGroupRooms'
  | 'addExpense'
  | 'updateExpense'
  | 'deleteExpense'
  | 'addVoucher'
  | 'deleteVoucher'
  | 'addDailyExpense'
  | 'addHrEntry'
  | 'deleteHrEntry'
  | 'updateHotelSettings'
  | 'addEmployee'
  | 'updateEmployee'
  | 'updateEmployeeSalary'
  | 'deleteEmployee'
  | 'updateTaxPercent'
  | 'addRoom'
  | 'updateRoom'
  | 'deleteRoom'
  | 'restoreUndoSnapshot'
  | 'savePlayConfig'
  | 'updateAdminCredentials';

export type OfflineOpStatus = 'pending' | 'syncing' | 'synced' | 'conflict' | 'failed';

export type OfflineSyncVisualState =
  | 'online'
  | 'offline'
  | 'pending'
  | 'syncing'
  | 'synced'
  | 'failed';

export interface RoomConflictSnapshot {
  roomId: string;
  rowIndex: number;
  roomNumber: string;
  status: string;
  guestName: string;
  companyName: string;
  fromDate: string;
  toDate: string;
  hasBooking: boolean;
  bookingCustomer: string;
  bookingFrom: string;
  bookingTo: string;
  lastModifiedBy?: string;
}

export interface OfflineOperation {
  id: string;
  idempotencyKey: string;
  hotelId: string;
  deviceId: string;
  type: OfflineOpType;
  label: string;
  target: string;
  actorName: string;
  actorRole: 'ADMIN' | 'EMP';
  payload: Record<string, unknown>;
  baseSnapshots: Record<string, RoomConflictSnapshot>;
  status: OfflineOpStatus;
  attempts: number;
  createdAt: number;
  updatedAt: number;
  nextRetryAt: number;
  lastError?: string;
  conflictReason?: string;
  serverSnapshot?: RoomConflictSnapshot | null;
  syncedAt?: number;
}

export interface OfflineMediaRecord {
  id: string; // e.g. local-media:med_xxx
  hotelId: string;
  scope: 'public' | 'private';
  dataUrl: string;
  sizeBytes: number;
  synced: boolean;
  remoteRef?: string;
  createdAt: number;
  lastError?: string;
}

export const MAX_RETRY_ATTEMPTS = 5;
export const BASE_RETRY_DELAY_MS = 3000;
export const MAX_RETRY_DELAY_MS = 60000;

export function makeRoomConflictSnapshot(room: Partial<RoomData> & { id: string; rowIndex: number }): RoomConflictSnapshot {
  return {
    roomId: room.id,
    rowIndex: room.rowIndex,
    roomNumber: String(room.number || ''),
    status: String(room.status || ''),
    guestName: String(room.guestName || ''),
    companyName: String(room.companyName || ''),
    fromDate: String(room.fromDate || ''),
    toDate: String(room.toDate || ''),
    hasBooking: Boolean(room.hasBooking),
    bookingCustomer: String(room.bookingCustomer || ''),
    bookingFrom: String(room.bookingFrom || ''),
    bookingTo: String(room.bookingTo || ''),
    lastModifiedBy: String(room.lastModifiedBy || ''),
  };
}

export function computeRetryDelayMs(attempts: number): number {
  const safe = Math.max(0, Math.min(attempts, 10));
  return Math.min(MAX_RETRY_DELAY_MS, BASE_RETRY_DELAY_MS * Math.pow(2, safe));
}

export function shouldRetryOp(op: OfflineOperation, nowMs: number): boolean {
  if (op.status === 'pending') return nowMs >= (op.nextRetryAt || 0);
  if (op.status === 'failed' && op.attempts < MAX_RETRY_ATTEMPTS) {
    return nowMs >= (op.nextRetryAt || 0);
  }
  return false;
}

export function isDuplicateOperation(
  existingOps: ReadonlyArray<Pick<OfflineOperation, 'id' | 'idempotencyKey'>>,
  candidateIdempotencyKey: string
): boolean {
  if (!candidateIdempotencyKey) return false;
  return existingOps.some((op) => op.idempotencyKey === candidateIdempotencyKey);
}

export function isNetworkErrorMessage(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('unreachable') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('failed to get document') ||
    msg.includes('load failed') ||
    msg.includes('deadline-exceeded') ||
    msg.includes('timeout') ||
    msg.includes('internet') ||
    msg.includes('connection')
  );
}

export function isPermanentAuthOrLicenseError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err || '');
  return (
    msg.includes('permission-denied') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('انتهت صلاحية تفعيل النظام') ||
    msg.includes('غير مخوّل') ||
    msg.includes('SESSION_EXPIRED') ||
    msg.includes('هذه العملية متاحة للمدير فقط') ||
    msg.includes('unauthenticated')
  );
}

export function deriveSyncVisualState(params: {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
  justSynced: boolean;
}): OfflineSyncVisualState {
  if (params.isSyncing) return 'syncing';
  if (!params.isOnline) return 'offline';
  if (params.conflictCount > 0 || params.failedCount > 0) return 'failed';
  if (params.pendingCount > 0) return 'pending';
  if (params.justSynced) return 'synced';
  return 'online';
}

function sameText(a: string | undefined, b: string | undefined): boolean {
  return String(a || '').trim() === String(b || '').trim();
}

export function detectRoomMutationConflict(
  op: Pick<OfflineOperation, 'type' | 'baseSnapshots' | 'payload'>,
  serverRoomsByRowIndex: Record<number, RoomConflictSnapshot | undefined>
): { conflict: false } | { conflict: true; reason: string; serverSnapshot: RoomConflictSnapshot | null } {
  const payload = op.payload || {};

  if (op.type === 'saveAdvanceReservation') {
    const rowIndex = Number(payload.rowIndex);
    const base = op.baseSnapshots[String(rowIndex)];
    const srv = serverRoomsByRowIndex[rowIndex];
    if (!srv) {
      return { conflict: true, reason: `الغرفة لم تعد موجودة على الخادم.`, serverSnapshot: null };
    }
    const isEditExisting = Boolean(base?.hasBooking);
    if (!isEditExisting && srv.hasBooking) {
      return {
        conflict: true,
        reason: `تعارض حجز: تم حجز الغرفة (${srv.roomNumber}) مسبقاً من جهاز آخر للعميل (${srv.bookingCustomer || '-'}) للفترة (${srv.bookingFrom || '-'} ← ${srv.bookingTo || '-'}).`,
        serverSnapshot: srv,
      };
    }
    if (
      isEditExisting &&
      (!srv.hasBooking ||
        !sameText(srv.bookingCustomer, base.bookingCustomer) ||
        !sameText(srv.bookingFrom, base.bookingFrom) ||
        !sameText(srv.bookingTo, base.bookingTo))
    ) {
      return {
        conflict: true,
        reason: `تعارض تعديل حجز: تغيّرت بيانات حجز الغرفة (${srv.roomNumber}) على الخادم قبل المزامنة.`,
        serverSnapshot: srv,
      };
    }
    if (srv.status === 'تحت الصيانة') {
      return {
        conflict: true,
        reason: `الغرفة (${srv.roomNumber}) أصبحت تحت الصيانة على الخادم.`,
        serverSnapshot: srv,
      };
    }
    return { conflict: false };
  }

  if (op.type === 'saveRoomBooking') {
    const rowIndex = Number(payload.rowIndex);
    const isEdit = Boolean(payload.isEdit);
    const base = op.baseSnapshots[String(rowIndex)];
    const srv = serverRoomsByRowIndex[rowIndex];
    if (!srv) {
      return { conflict: true, reason: `الغرفة لم تعد موجودة على الخادم.`, serverSnapshot: null };
    }
    if (!isEdit && srv.status === 'مشغولة') {
      return {
        conflict: true,
        reason: `تعارض تسكين: الغرفة (${srv.roomNumber}) شُغلت مسبقاً من جهاز آخر باسم (${srv.guestName || '-'}).`,
        serverSnapshot: srv,
      };
    }
    if (!isEdit && srv.status === 'تحت الصيانة') {
      return {
        conflict: true,
        reason: `تعارض حالة: الغرفة (${srv.roomNumber}) تحت الصيانة على الخادم.`,
        serverSnapshot: srv,
      };
    }
    if (
      isEdit &&
      base &&
      (srv.status !== 'مشغولة' || !sameText(srv.guestName, base.guestName))
    ) {
      return {
        conflict: true,
        reason: `تعارض تعديل إقامة: تغيّر النزيل أو أُخليت الغرفة (${srv.roomNumber}) على الخادم (${srv.guestName || srv.status}).`,
        serverSnapshot: srv,
      };
    }
    return { conflict: false };
  }

  if (op.type === 'cancelAdvanceReservation') {
    const rowIndex = Number(payload.rowIndex);
    const base = op.baseSnapshots[String(rowIndex)];
    const srv = serverRoomsByRowIndex[rowIndex];
    if (!srv) return { conflict: true, reason: `الغرفة لم تعد موجودة على الخادم.`, serverSnapshot: null };
    if (base?.hasBooking && srv.hasBooking && !sameText(srv.bookingCustomer, base.bookingCustomer)) {
      return {
        conflict: true,
        reason: `تعارض إلغاء حجز: الحجز الحالي للغرفة (${srv.roomNumber}) يعود لعميل آخر (${srv.bookingCustomer || '-'}).`,
        serverSnapshot: srv,
      };
    }
    return { conflict: false };
  }

  if (op.type === 'transferOccupiedGuest') {
    const fromRow = Number(payload.fromRowIndex);
    const toRow = Number(payload.toRowIndex);
    const baseSrc = op.baseSnapshots[String(fromRow)];
    const srvSrc = serverRoomsByRowIndex[fromRow];
    const srvDst = serverRoomsByRowIndex[toRow];
    if (!srvSrc || !srvDst) {
      return { conflict: true, reason: `إحدى الغرفتين غير موجودة على الخادم.`, serverSnapshot: srvDst || srvSrc || null };
    }
    if (srvSrc.status !== 'مشغولة' || (baseSrc && !sameText(srvSrc.guestName, baseSrc.guestName))) {
      return {
        conflict: true,
        reason: `تعارض نقل نزيل: تغيّرت حالة الغرفة المصدر (${srvSrc.roomNumber}) على الخادم.`,
        serverSnapshot: srvSrc,
      };
    }
    if (srvDst.status !== 'متاحة') {
      return {
        conflict: true,
        reason: `تعارض نقل نزيل: الغرفة الوجهة (${srvDst.roomNumber}) لم تعد متاحة على الخادم (${srvDst.status}).`,
        serverSnapshot: srvDst,
      };
    }
    return { conflict: false };
  }

  if (op.type === 'transferRoomReservation') {
    const fromRow = Number(payload.fromRowIndex);
    const toRow = Number(payload.toRowIndex);
    const baseSrc = op.baseSnapshots[String(fromRow)];
    const srvSrc = serverRoomsByRowIndex[fromRow];
    const srvDst = serverRoomsByRowIndex[toRow];
    if (!srvSrc || !srvDst) {
      return { conflict: true, reason: `إحدى الغرفتين غير موجودة على الخادم.`, serverSnapshot: srvDst || srvSrc || null };
    }
    if (!srvSrc.hasBooking || (baseSrc && !sameText(srvSrc.bookingCustomer, baseSrc.bookingCustomer))) {
      return {
        conflict: true,
        reason: `تعارض نقل حجز: تغيّر الحجز في الغرفة المصدر (${srvSrc.roomNumber}) على الخادم.`,
        serverSnapshot: srvSrc,
      };
    }
    if (srvDst.hasBooking) {
      return {
        conflict: true,
        reason: `تعارض نقل حجز: الغرفة الوجهة (${srvDst.roomNumber}) تحتوي على حجز آخر للعميل (${srvDst.bookingCustomer || '-'}).`,
        serverSnapshot: srvDst,
      };
    }
    if (srvDst.status === 'تحت الصيانة') {
      return {
        conflict: true,
        reason: `الغرفة الوجهة (${srvDst.roomNumber}) تحت الصيانة على الخادم.`,
        serverSnapshot: srvDst,
      };
    }
    return { conflict: false };
  }

  if (op.type === 'settleAndCheckoutRoom') {
    const rowIndex = Number(payload.rowIndex);
    const base = op.baseSnapshots[String(rowIndex)];
    const srv = serverRoomsByRowIndex[rowIndex];
    if (!srv) return { conflict: true, reason: `الغرفة لم تعد موجودة على الخادم.`, serverSnapshot: null };
    if (srv.status !== 'مشغولة') {
      return {
        conflict: true,
        reason: `تم إخلاء الغرفة (${srv.roomNumber}) مسبقاً من جهاز آخر (الحالة الحالية: ${srv.status}).`,
        serverSnapshot: srv,
      };
    }
    if (base && !sameText(srv.guestName, base.guestName)) {
      return {
        conflict: true,
        reason: `تعارض إخلاء: تغيّر النزيل في الغرفة (${srv.roomNumber}) على الخادم إلى (${srv.guestName || '-'}).`,
        serverSnapshot: srv,
      };
    }
    return { conflict: false };
  }

  if (op.type === 'setRoomCleaningDone' || op.type === 'setRoomMaintenance') {
    const rowIndex = Number(payload.rowIndex);
    const srv = serverRoomsByRowIndex[rowIndex];
    if (!srv) return { conflict: true, reason: `الغرفة لم تعد موجودة على الخادم.`, serverSnapshot: null };
    if (srv.status === 'مشغولة') {
      return {
        conflict: true,
        reason: `تعارض حالة: الغرفة (${srv.roomNumber}) مشغولة حالياً باسم (${srv.guestName || '-'}) على الخادم.`,
        serverSnapshot: srv,
      };
    }
    return { conflict: false };
  }

  return { conflict: false };
}

function emptyRoomCopy(room: RoomData): RoomData {
  return {
    ...room,
    status: 'تحت التنظيف',
    fromDate: '',
    toDate: '',
    guestName: '',
    companyName: '',
    phone: '',
    nights: '',
    guestsCount: '',
    price: '',
    discountPercent: '',
    discountAmount: '',
    totalAmount: '',
    groupPersonPrice: '',
    paidAmount: '',
    remainingAmount: '',
    notes: '',
    paymentMethod: 'نقدي',
    lastModifiedBy: '',
  };
}

export function applyPendingOpsToAppState(
  baseState: AppStateResponse,
  operations: ReadonlyArray<OfflineOperation>
): AppStateResponse {
  const activeOps = operations
    .filter((op) => op.hotelId === baseState.hotelId && (op.status === 'pending' || op.status === 'syncing'))
    .sort((a, b) => a.createdAt - b.createdAt);

  if (activeOps.length === 0) return baseState;

  let rooms = baseState.rooms.map((r) => ({ ...r }));
  let employees = (baseState.employees || []).map((e) => ({ ...e }));
  let expenses: ExpenseRecord[] = (baseState.expenses || []).map((x) => ({ ...x }));
  let vouchers: VoucherRecord[] = (baseState.vouchers || []).map((v) => ({ ...v }));
  let hrEntries: HrEntry[] = (baseState.hrEntries || []).map((h) => ({ ...h }));
  const expenseCategories = [...(baseState.expenseCategories || [])];
  let hotelMeta: Partial<AppStateResponse> = {};

  const ensureCategory = (cat: unknown) => {
    const clean = String(cat || '').trim();
    if (clean && !expenseCategories.includes(clean)) expenseCategories.push(clean);
  };

  for (const op of activeOps) {
    const p = op.payload || {};
    switch (op.type) {
      case 'setRoomCleaningDone': {
        const idx = rooms.findIndex((r) => r.rowIndex === Number(p.rowIndex));
        if (idx >= 0 && rooms[idx].status !== 'مشغولة') {
          rooms[idx].status = 'متاحة';
        }
        break;
      }
      case 'setRoomMaintenance': {
        const idx = rooms.findIndex((r) => r.rowIndex === Number(p.rowIndex));
        if (idx >= 0 && rooms[idx].status !== 'مشغولة') {
          rooms[idx].status = Boolean(p.underMaintenance) ? 'تحت الصيانة' : 'متاحة';
        }
        break;
      }
      case 'saveRoomBooking': {
        const idx = rooms.findIndex((r) => r.rowIndex === Number(p.rowIndex));
        if (idx >= 0) {
          const prev = rooms[idx];
          rooms[idx] = {
            ...prev,
            status: 'مشغولة',
            fromDate: String(p.fromDate ?? prev.fromDate),
            toDate: String(p.toDate ?? prev.toDate),
            guestName: String(p.guestName ?? prev.guestName),
            companyName: String(p.companyName ?? prev.companyName),
            phone: String(p.phone ?? prev.phone),
            nights: String(p.nights ?? prev.nights),
            guestsCount: String(p.guestsCount ?? prev.guestsCount),
            price: String(p.price ?? prev.price),
            discountPercent: String(p.discountPercent ?? ''),
            discountAmount: String(p.discountAmount ?? ''),
            totalAmount: String(p.totalAmount ?? prev.totalAmount ?? ''),
            groupPersonPrice: String(p.groupPersonPrice ?? ''),
            paidAmount: String(p.paidAmount ?? prev.paidAmount),
            remainingAmount: String(p.remainingAmount ?? prev.remainingAmount),
            notes: String(p.notes ?? prev.notes),
            paymentMethod: String(p.paymentMethod ?? prev.paymentMethod),
            ...(p.lastModifiedBy ? { lastModifiedBy: String(p.lastModifiedBy) } : {}),
            ...(p.clearReservation
              ? {
                  hasBooking: false,
                  bookingStatus: '',
                  bookingFrom: '',
                  bookingTo: '',
                  bookingCustomer: '',
                  bookingPhone: '',
                  bookingPrice: '',
                  bookingBy: '',
                  bookingDeposit: '',
                }
              : {}),
          };
        }
        break;
      }
      case 'saveAdvanceReservation': {
        const idx = rooms.findIndex((r) => r.rowIndex === Number(p.rowIndex));
        if (idx >= 0) {
          rooms[idx] = {
            ...rooms[idx],
            hasBooking: true,
            bookingStatus: 'محجوزة',
            bookingFrom: String(p.bookingFrom || ''),
            bookingTo: String(p.bookingTo || ''),
            bookingCustomer: String(p.bookingCustomer || ''),
            bookingPhone: String(p.bookingPhone || ''),
            bookingPrice: String(p.bookingPrice || ''),
            bookingDeposit: String(p.bookingDeposit || ''),
            bookingPayment: String(p.bookingPayment || 'FIB'),
            bookingBy: `${op.actorName} (محفوظ محلياً - بانتظار المزامنة)`,
          };
        }
        break;
      }
      case 'cancelAdvanceReservation': {
        const idx = rooms.findIndex((r) => r.rowIndex === Number(p.rowIndex));
        if (idx >= 0) {
          rooms[idx] = {
            ...rooms[idx],
            hasBooking: false,
            bookingStatus: '',
            bookingFrom: '',
            bookingTo: '',
            bookingCustomer: '',
            bookingPhone: '',
            bookingPrice: '',
            bookingBy: '',
            bookingDeposit: '',
          };
        }
        break;
      }
      case 'transferRoomReservation': {
        const srcIdx = rooms.findIndex((r) => r.rowIndex === Number(p.fromRowIndex));
        const dstIdx = rooms.findIndex((r) => r.rowIndex === Number(p.toRowIndex));
        if (srcIdx >= 0 && dstIdx >= 0) {
          const src = rooms[srcIdx];
          rooms[dstIdx] = {
            ...rooms[dstIdx],
            hasBooking: true,
            bookingStatus: 'محجوزة',
            bookingFrom: src.bookingFrom,
            bookingTo: src.bookingTo,
            bookingCustomer: src.bookingCustomer,
            bookingPhone: src.bookingPhone,
            bookingPrice: src.bookingPrice,
            bookingDeposit: src.bookingDeposit,
            bookingPayment: src.bookingPayment,
            bookingBy: `${op.actorName} (نقل حجز محلي - بانتظار المزامنة)`,
          };
          rooms[srcIdx] = {
            ...src,
            hasBooking: false,
            bookingStatus: '',
            bookingFrom: '',
            bookingTo: '',
            bookingCustomer: '',
            bookingPhone: '',
            bookingPrice: '',
            bookingDeposit: '',
            bookingBy: '',
          };
        }
        break;
      }
      case 'settleAndCheckoutRoom': {
        const idx = rooms.findIndex((r) => r.rowIndex === Number(p.rowIndex));
        if (idx >= 0) {
          rooms[idx] = emptyRoomCopy(rooms[idx]);
        }
        break;
      }
      case 'transferOccupiedGuest': {
        const srcIdx = rooms.findIndex((r) => r.rowIndex === Number(p.fromRowIndex));
        const dstIdx = rooms.findIndex((r) => r.rowIndex === Number(p.toRowIndex));
        if (srcIdx >= 0 && dstIdx >= 0) {
          const src = rooms[srcIdx];
          rooms[dstIdx] = {
            ...rooms[dstIdx],
            status: 'مشغولة',
            fromDate: src.fromDate,
            toDate: src.toDate,
            guestName: src.guestName,
            companyName: src.companyName,
            phone: src.phone,
            nights: src.nights,
            guestsCount: src.guestsCount,
            groupPersonPrice: src.groupPersonPrice || '',
            price: src.price,
            discountPercent: src.discountPercent || '',
            discountAmount: src.discountAmount || '',
            totalAmount: src.totalAmount || '',
            paidAmount: src.paidAmount,
            remainingAmount: src.remainingAmount,
            notes: src.notes,
            paymentMethod: src.paymentMethod,
            lastModifiedBy: src.lastModifiedBy,
          };
          rooms[srcIdx] = emptyRoomCopy(src);
        }
        break;
      }
      case 'checkoutCompanyGroupRooms': {
        const target = String(p.companyName || '').trim().toLowerCase();
        for (let i = 0; i < rooms.length; i += 1) {
          if (
            rooms[i].status === 'مشغولة' &&
            String(rooms[i].companyName || '').trim().toLowerCase() === target
          ) {
            rooms[i] = emptyRoomCopy(rooms[i]);
          }
        }
        break;
      }
      case 'addExpense': {
        const expId = String(p.expenseId || op.idempotencyKey);
        if (!expenses.some((x) => x.id === expId)) {
          expenses.unshift({
            id: expId,
            category: String(p.category || ''),
            amount: Number(p.amount || 0),
            expenseDate: String(p.expenseDate || ''),
            note: String(p.note || ''),
            recordedBy: op.actorName,
          });
        }
        ensureCategory(p.category);
        break;
      }
      case 'updateExpense': {
        const expId = String(p.expenseId || '');
        expenses = expenses.map((x) =>
          x.id === expId
            ? {
                ...x,
                category: String(p.category || x.category),
                amount: Number(p.amount ?? x.amount),
                expenseDate: String(p.expenseDate || x.expenseDate),
                note: String(p.note ?? x.note),
              }
            : x
        );
        ensureCategory(p.category);
        break;
      }
      case 'deleteExpense': {
        const expId = String(p.expenseId || '');
        expenses = expenses.filter((x) => x.id !== expId);
        break;
      }
      case 'addVoucher':
      case 'addDailyExpense': {
        const vId = String(p.voucherId || op.idempotencyKey);
        const linkedExpId = String(p.expenseId || '');
        if (!vouchers.some((v) => v.id === vId)) {
          vouchers.unshift({
            id: vId,
            voucherNumber: String(p.voucherNumber || 'OFFLINE'),
            partyName: String(p.partyName || op.actorName),
            category: String(p.category || ''),
            amount: Number(p.amount || 0),
            voucherDate: String(p.voucherDate || p.expenseDate || ''),
            note: String(p.note || ''),
            recordedBy: op.actorName,
            linkedExpenseId: linkedExpId,
          });
        }
        if (linkedExpId && p.includeInExpenses !== false && !expenses.some((x) => x.id === linkedExpId)) {
          expenses.unshift({
            id: linkedExpId,
            category: String(p.category || ''),
            amount: Number(p.amount || 0),
            expenseDate: String(p.voucherDate || p.expenseDate || ''),
            note: String(p.note || ''),
            recordedBy: op.actorName,
            voucherId: vId,
          });
        }
        ensureCategory(p.category);
        break;
      }
      case 'deleteVoucher': {
        const vId = String(p.voucherId || '');
        const linkedExpId = String(p.linkedExpenseId || '');
        vouchers = vouchers.filter((v) => v.id !== vId);
        if (linkedExpId) expenses = expenses.filter((x) => x.id !== linkedExpId);
        break;
      }
      case 'addHrEntry': {
        const entryId = String(p.entryId || op.idempotencyKey);
        if (!hrEntries.some((h) => h.id === entryId)) {
          hrEntries.unshift({
            id: entryId,
            employeeName: String(p.employeeName || ''),
            kind: (p.kind === 'leave' ? 'leave' : 'advance'),
            amount: Number(p.amount || 0),
            leaveDays: Number(p.leaveDays || 0),
            fromDate: String(p.fromDate || ''),
            toDate: String(p.toDate || ''),
            entryDate: String(p.entryDate || ''),
            note: String(p.note || ''),
          });
        }
        break;
      }
      case 'deleteHrEntry': {
        const entryId = String(p.entryId || '');
        hrEntries = hrEntries.filter((h) => h.id !== entryId);
        break;
      }
      case 'updateHotelSettings': {
        const nextMeta: Partial<AppStateResponse> = { ...hotelMeta };
        if (typeof p.hotelName === 'string' && p.hotelName.trim()) nextMeta.hotelName = p.hotelName;
        if ('hotelPhone' in p) nextMeta.hotelPhone = String(p.hotelPhone || '');
        if ('hotelPhone1' in p) nextMeta.hotelPhone1 = String(p.hotelPhone1 || '');
        if ('hotelPhone2' in p) nextMeta.hotelPhone2 = String(p.hotelPhone2 || '');
        if ('hotelPhone3' in p) nextMeta.hotelPhone3 = String(p.hotelPhone3 || '');
        if ('hotelAddress' in p) nextMeta.hotelAddress = String(p.hotelAddress || '');
        if ('hotelEmail' in p) nextMeta.hotelEmail = String(p.hotelEmail || '');
        if (p.clearLocation === true) {
          nextMeta.hotelMapUrl = '';
          nextMeta.hotelLocationQr = '';
          nextMeta.hasLocationQr = false;
        } else {
          if ('hotelMapUrl' in p) nextMeta.hotelMapUrl = String(p.hotelMapUrl || '');
          if ('hotelLocationQr' in p) {
            nextMeta.hotelLocationQr = String(p.hotelLocationQr || '');
            nextMeta.hasLocationQr = Boolean(p.hotelLocationQr);
          }
        }
        if (p.removeLogo === true) {
          nextMeta.hotelLogo = String(p.previewLogo || baseState.appIcon || baseState.hotelLogo);
          nextMeta.hasCustomLogo = false;
        } else if (typeof p.previewLogo === 'string' && p.previewLogo) {
          nextMeta.hotelLogo = p.previewLogo;
          nextMeta.hasCustomLogo = true;
        }
        if (p.removeBarcode === true) {
          nextMeta.hotelBarcode = '';
          nextMeta.hasCustomBarcode = false;
        } else if (typeof p.previewBarcode === 'string') {
          nextMeta.hotelBarcode = p.previewBarcode;
          nextMeta.hasCustomBarcode = Boolean(p.previewBarcode);
        }
        if (Array.isArray(p.carouselTexts)) {
          nextMeta.carouselTexts = p.carouselTexts.map((x) => String(x || '')).filter(Boolean);
        }
        if (Array.isArray(p.previewCarouselImages)) {
          nextMeta.carouselImages = p.previewCarouselImages.map((x) => String(x || '')).filter(Boolean);
        }
        if ('hideLoginButton' in p && typeof p.hideLoginButton === 'boolean') {
          nextMeta.hideLoginButton = p.hideLoginButton;
        }
        if ('hideServicesButton' in p && typeof p.hideServicesButton === 'boolean') {
          nextMeta.hideServicesButton = p.hideServicesButton;
        }
        hotelMeta = nextMeta;
        break;
      }
      case 'addEmployee': {
        const empId = String(p.empId || op.idempotencyKey);
        const empName = String(p.name || '').trim();
        const roleRaw = String(p.accessRole || '').trim();
        const accessRole =
          roleRaw === 'reception' || roleRaw === 'housekeeping' || roleRaw === 'accountant'
            ? roleRaw
            : roleRaw === 'full'
              ? 'full'
              : undefined;
        if (empName && !employees.some((e) => e.id === empId || e.name.toLowerCase() === empName.toLowerCase())) {
          employees.push({
            id: empId,
            name: empName,
            salary: Number(p.salary || 0),
            ...(accessRole ? { accessRole } : {}),
          });
        }
        break;
      }
      case 'updateEmployee': {
        const empId = String(p.empId || '');
        const originalName = String(p.originalName || '');
        const newName = String(p.newName || '').trim();
        const nextSalary = p.salary !== undefined ? Number(p.salary || 0) : undefined;
        const roleRaw = p.accessRole !== undefined ? String(p.accessRole || '').trim() : '';
        const nextAccessRole =
          roleRaw === 'full' || roleRaw === 'reception' || roleRaw === 'housekeeping' || roleRaw === 'accountant'
            ? roleRaw
            : undefined;
        employees = employees.map((e) =>
          (empId && e.id === empId) || (originalName && e.name === originalName)
            ? {
                ...e,
                ...(newName ? { name: newName } : {}),
                ...(nextSalary !== undefined ? { salary: nextSalary } : {}),
                ...(nextAccessRole ? { accessRole: nextAccessRole } : {}),
              }
            : e
        );
        break;
      }
      case 'updateEmployeeSalary': {
        const empId = String(p.empId || '');
        const empName = String(p.employeeName || '');
        const salary = Math.max(0, Number(p.salary || 0));
        employees = employees.map((e) =>
          (empId && e.id === empId) || (empName && e.name === empName)
            ? { ...e, salary }
            : e
        );
        break;
      }
      case 'deleteEmployee': {
        const empId = String(p.empId || '');
        const empName = String(p.name || '');
        employees = employees.filter(
          (e) => !((empId && e.id === empId) || (empName && e.name === empName))
        );
        break;
      }
      case 'updateTaxPercent': {
        hotelMeta = {
          ...hotelMeta,
          taxPercent: Math.max(0, Math.min(100, Number(p.taxPercent || 0))),
        };
        break;
      }
      case 'addRoom': {
        const rowIndex = Number(p.rowIndex);
        const roomNumber = String(p.number || '').trim();
        if (roomNumber && !rooms.some((r) => r.rowIndex === rowIndex || r.number.toLowerCase() === roomNumber.toLowerCase())) {
          const roomId = String(p.roomId || `room_${rowIndex}`);
          const previewImages = Array.isArray(p.previewImages)
            ? p.previewImages.map((x) => String(x || '')).filter(Boolean)
            : [];
          rooms.push({
            id: roomId,
            rowIndex,
            number: roomNumber,
            type: (String(p.type || 'مفردة') as RoomData['type']),
            beds: String(p.beds || '1'),
            floor: String(p.floor || '').trim().slice(0, 20),
            status: 'متاحة',
            fromDate: '',
            toDate: '',
            guestName: '',
            companyName: '',
            phone: '',
            nights: '',
            guestsCount: '',
            price: '',
            discountPercent: '',
            discountAmount: '',
            totalAmount: '',
            groupPersonPrice: '',
            paidAmount: '',
            remainingAmount: '',
            notes: '',
            paymentMethod: 'نقدي',
            lastModifiedBy: '',
            images: previewImages,
            hasBooking: false,
            bookingStatus: '',
            bookingFrom: '',
            bookingTo: '',
            bookingCustomer: '',
            bookingPhone: '',
            bookingPrice: '',
            bookingBy: '',
            bookingPayment: 'FIB',
            bookingDeposit: '',
          });
          rooms.sort((a, b) => {
            const na = String(a.number ?? '').trim().toUpperCase();
            const nb = String(b.number ?? '').trim().toUpperCase();
            if (na !== nb) {
              if (!na) return 1;
              if (!nb) return -1;
              const cmp = na.localeCompare(nb, 'en', { numeric: true, sensitivity: 'base' });
              if (cmp !== 0) return cmp;
            }
            return Number(a.rowIndex) - Number(b.rowIndex);
          });
        }
        break;
      }
      case 'updateRoom': {
        const rowIndex = Number(p.rowIndex);
        const idx = rooms.findIndex((r) => r.rowIndex === rowIndex);
        if (idx >= 0) {
          const prev = rooms[idx];
          let nextStatus = prev.status;
          if (typeof p.isMaintenance === 'boolean' && prev.status !== 'مشغولة') {
            nextStatus = p.isMaintenance
              ? 'تحت الصيانة'
              : prev.status === 'تحت الصيانة'
                ? 'متاحة'
                : prev.status;
          }
          rooms[idx] = {
            ...prev,
            number: String(p.number ?? prev.number),
            type: (String(p.type ?? prev.type) as RoomData['type']),
            beds: String(p.beds ?? prev.beds),
            floor:
              p.floor !== undefined
                ? String(p.floor || '').trim().slice(0, 20)
                : prev.floor || '',
            status: nextStatus,
            ...(Array.isArray(p.previewImages)
              ? { images: p.previewImages.map((x) => String(x || '')).filter(Boolean) }
              : {}),
          };
        }
        break;
      }
      case 'deleteRoom': {
        const rowIndex = Number(p.rowIndex);
        rooms = rooms.filter((r) => r.rowIndex !== rowIndex);
        break;
      }
      case 'restoreUndoSnapshot': {
        const snap = p.undoPayload as
          | {
              type?: string;
              roomSnapshot?: { rowIndex: number; room: RoomData };
              roomsList?: Array<{ rowIndex: number; room: RoomData }>;
            }
          | undefined;
        if (snap?.type === 'room_snapshot' && snap.roomSnapshot) {
          const idx = rooms.findIndex((r) => r.rowIndex === Number(snap.roomSnapshot!.rowIndex));
          if (idx >= 0) {
            rooms[idx] = { ...rooms[idx], ...snap.roomSnapshot.room };
          }
        } else if (snap?.type === 'multi_rooms_snapshot' && Array.isArray(snap.roomsList)) {
          for (const item of snap.roomsList) {
            const idx = rooms.findIndex((r) => r.rowIndex === Number(item.rowIndex));
            if (idx >= 0) {
              rooms[idx] = { ...rooms[idx], ...item.room };
            }
          }
        }
        break;
      }
      case 'savePlayConfig': {
        if (p.playConfig && typeof p.playConfig === 'object') {
          hotelMeta = {
            ...hotelMeta,
            playConfig: p.playConfig as AppStateResponse['playConfig'],
          };
        }
        break;
      }
      case 'updateAdminCredentials': {
        break;
      }
    }
  }

  return {
    ...baseState,
    ...hotelMeta,
    employees,
    rooms,
    expenses,
    vouchers,
    hrEntries,
    expenseCategories,
  };
}
