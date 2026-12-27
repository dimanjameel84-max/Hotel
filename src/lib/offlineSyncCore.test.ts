import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppStateResponse, RoomData } from '../types';
import {
  applyPendingOpsToAppState,
  BASE_RETRY_DELAY_MS,
  computeRetryDelayMs,
  deriveSyncVisualState,
  detectRoomMutationConflict,
  isDuplicateOperation,
  isNetworkErrorMessage,
  isPermanentAuthOrLicenseError,
  makeRoomConflictSnapshot,
  MAX_RETRY_ATTEMPTS,
  MAX_RETRY_DELAY_MS,
  shouldRetryOp,
  type OfflineOperation,
} from './offlineSyncCore';

function makeRoom(overrides: Partial<RoomData> = {}): RoomData {
  return {
    id: 'room_2',
    rowIndex: 2,
    number: '101',
    type: 'مزدوجة',
    beds: '2',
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
    images: [],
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
    ...overrides,
  };
}

function makeBaseState(rooms: RoomData[]): AppStateResponse {
  return {
    isSetup: true,
    hotelId: 'hotel_1',
    isActivated: true,
    hotelName: 'Test Hotel',
    hotelPhone: '',
    hotelLogo: '',
    carouselTexts: [],
    carouselImages: [],
    employees: [],
    rooms,
    expenses: [],
    vouchers: [],
    hrEntries: [],
    expenseCategories: [],
  };
}

function makeOp(overrides: Partial<OfflineOperation>): OfflineOperation {
  return {
    id: 'op_1',
    idempotencyKey: 'idem_1',
    hotelId: 'hotel_1',
    deviceId: 'dev_aaa',
    type: 'saveAdvanceReservation',
    label: 'حجز مسبق',
    target: 'غرفة 101',
    actorName: 'Ali',
    actorRole: 'EMP',
    payload: { rowIndex: 2 },
    baseSnapshots: {},
    status: 'pending',
    attempts: 0,
    createdAt: 1000,
    updatedAt: 1000,
    nextRetryAt: 0,
    ...overrides,
  };
}

test('detects double-booking conflict when two devices reserve the same room offline', () => {
  const baseRoom = makeRoom({ hasBooking: false });
  const serverRoom = makeRoom({
    hasBooking: true,
    bookingCustomer: 'جهاز آخر',
    bookingFrom: '2026-12-20',
    bookingTo: '2026-12-22',
  });
  const op = makeOp({
    type: 'saveAdvanceReservation',
    payload: { rowIndex: 2, bookingCustomer: 'أحمد' },
    baseSnapshots: { '2': makeRoomConflictSnapshot(baseRoom) },
  });
  const result = detectRoomMutationConflict(op, { 2: makeRoomConflictSnapshot(serverRoom) });
  assert.equal(result.conflict, true);
  if (result.conflict) {
    assert.match(result.reason, /تعارض حجز/);
    assert.equal(result.serverSnapshot?.bookingCustomer, 'جهاز آخر');
  }
});

test('allows advance reservation when room is still free on server', () => {
  const baseRoom = makeRoom({ hasBooking: false });
  const op = makeOp({
    type: 'saveAdvanceReservation',
    payload: { rowIndex: 2 },
    baseSnapshots: { '2': makeRoomConflictSnapshot(baseRoom) },
  });
  const result = detectRoomMutationConflict(op, { 2: makeRoomConflictSnapshot(baseRoom) });
  assert.equal(result.conflict, false);
});

test('detects double check-in conflict on occupied room', () => {
  const serverRoom = makeRoom({ status: 'مشغولة', guestName: 'زيد' });
  const op = makeOp({
    type: 'saveRoomBooking',
    payload: { rowIndex: 2, isEdit: false, guestName: 'عمر' },
    baseSnapshots: { '2': makeRoomConflictSnapshot(makeRoom()) },
  });
  const result = detectRoomMutationConflict(op, { 2: makeRoomConflictSnapshot(serverRoom) });
  assert.equal(result.conflict, true);
});

test('detects transfer guest conflict when destination room is no longer available', () => {
  const src = makeRoom({ id: 'room_2', rowIndex: 2, number: '101', status: 'مشغولة', guestName: 'أحمد' });
  const dstOccupied = makeRoom({ id: 'room_3', rowIndex: 3, number: '102', status: 'مشغولة', guestName: 'سارة' });
  const op = makeOp({
    type: 'transferOccupiedGuest',
    payload: { fromRowIndex: 2, toRowIndex: 3 },
    baseSnapshots: {
      '2': makeRoomConflictSnapshot(src),
      '3': makeRoomConflictSnapshot(makeRoom({ id: 'room_3', rowIndex: 3, number: '102' })),
    },
  });
  const result = detectRoomMutationConflict(op, {
    2: makeRoomConflictSnapshot(src),
    3: makeRoomConflictSnapshot(dstOccupied),
  });
  assert.equal(result.conflict, true);
});

test('detects duplicate checkout conflict when room was already checked out by another device', () => {
  const baseSrc = makeRoom({ status: 'مشغولة', guestName: 'خالد' });
  const srvSrc = makeRoom({ status: 'تحت التنظيف', guestName: '' });
  const op = makeOp({
    type: 'settleAndCheckoutRoom',
    payload: { rowIndex: 2 },
    baseSnapshots: { '2': makeRoomConflictSnapshot(baseSrc) },
  });
  const result = detectRoomMutationConflict(op, { 2: makeRoomConflictSnapshot(srvSrc) });
  assert.equal(result.conflict, true);
});

test('applyPendingOpsToAppState replays reservation, check-in, transfer, checkout, and daily expense deterministically', () => {
  const r1 = makeRoom({ id: 'room_2', rowIndex: 2, number: '101', status: 'متاحة' });
  const r2 = makeRoom({ id: 'room_3', rowIndex: 3, number: '102', status: 'متاحة' });
  const base = makeBaseState([r1, r2]);

  const ops: OfflineOperation[] = [
    makeOp({
      id: 'op_res',
      idempotencyKey: 'idem_res',
      type: 'saveAdvanceReservation',
      createdAt: 100,
      payload: {
        rowIndex: 2,
        bookingCustomer: 'نور',
        bookingFrom: '2026-12-20',
        bookingTo: '2026-12-21',
        bookingDeposit: '25000',
      },
    }),
    makeOp({
      id: 'op_in',
      idempotencyKey: 'idem_in',
      type: 'saveRoomBooking',
      createdAt: 200,
      payload: {
        rowIndex: 2,
        guestName: 'علي',
        fromDate: '2026-12-19',
        toDate: '2026-12-20',
        price: '50000',
        totalAmount: '50000',
        paidAmount: '50000',
        clearReservation: true,
      },
    }),
    makeOp({
      id: 'op_move',
      idempotencyKey: 'idem_move',
      type: 'transferOccupiedGuest',
      createdAt: 300,
      payload: { fromRowIndex: 2, toRowIndex: 3 },
    }),
    makeOp({
      id: 'op_exp',
      idempotencyKey: 'exp_offline_1',
      type: 'addDailyExpense',
      createdAt: 400,
      payload: {
        voucherId: 'vch_1',
        expenseId: 'exp_1',
        voucherNumber: 'V-OFF-1',
        partyName: 'سوق',
        category: 'مواد تنظيف',
        amount: 15000,
        expenseDate: '2026-12-19',
        note: 'مستلزمات',
      },
    }),
  ];

  const projected = applyPendingOpsToAppState(base, ops);
  const pr1 = projected.rooms.find((r) => r.rowIndex === 2)!;
  const pr2 = projected.rooms.find((r) => r.rowIndex === 3)!;

  assert.equal(pr1.status, 'تحت التنظيف');
  assert.equal(pr1.hasBooking, false);
  assert.equal(pr2.status, 'مشغولة');
  assert.equal(pr2.guestName, 'علي');
  assert.equal(projected.expenses?.length, 1);
  assert.equal(projected.vouchers?.length, 1);
  assert.ok(projected.expenseCategories?.includes('مواد تنظيف'));

  // Re-applying identical expense op must not duplicate records
  const reapplied = applyPendingOpsToAppState(projected, [ops[3]]);
  assert.equal(reapplied.expenses?.length, 1);
  assert.equal(reapplied.vouchers?.length, 1);
});

test('prevents duplicate queued operation detection by idempotencyKey', () => {
  const existing = [{ id: 'op_1', idempotencyKey: 'key_abc' }];
  assert.equal(isDuplicateOperation(existing, 'key_abc'), true);
  assert.equal(isDuplicateOperation(existing, 'key_xyz'), false);
});

test('exponential retry backoff caps cleanly and stops after max retries', () => {
  assert.equal(computeRetryDelayMs(0), BASE_RETRY_DELAY_MS);
  assert.equal(computeRetryDelayMs(1), BASE_RETRY_DELAY_MS * 2);
  assert.equal(computeRetryDelayMs(10), MAX_RETRY_DELAY_MS);

  const retryable = makeOp({ status: 'failed', attempts: 2, nextRetryAt: 5000 });
  assert.equal(shouldRetryOp(retryable, 4000), false);
  assert.equal(shouldRetryOp(retryable, 5000), true);

  const exhausted = makeOp({ status: 'failed', attempts: MAX_RETRY_ATTEMPTS, nextRetryAt: 0 });
  assert.equal(shouldRetryOp(exhausted, 999999), false);
});

test('derives all 6 visual sync states accurately', () => {
  assert.equal(
    deriveSyncVisualState({ isOnline: true, isSyncing: true, pendingCount: 2, failedCount: 0, conflictCount: 0, justSynced: false }),
    'syncing'
  );
  assert.equal(
    deriveSyncVisualState({ isOnline: false, isSyncing: false, pendingCount: 2, failedCount: 0, conflictCount: 0, justSynced: false }),
    'offline'
  );
  assert.equal(
    deriveSyncVisualState({ isOnline: true, isSyncing: false, pendingCount: 0, failedCount: 0, conflictCount: 1, justSynced: false }),
    'failed'
  );
  assert.equal(
    deriveSyncVisualState({ isOnline: true, isSyncing: false, pendingCount: 3, failedCount: 0, conflictCount: 0, justSynced: false }),
    'pending'
  );
  assert.equal(
    deriveSyncVisualState({ isOnline: true, isSyncing: false, pendingCount: 0, failedCount: 0, conflictCount: 0, justSynced: true }),
    'synced'
  );
  assert.equal(
    deriveSyncVisualState({ isOnline: true, isSyncing: false, pendingCount: 0, failedCount: 0, conflictCount: 0, justSynced: false }),
    'online'
  );
});

test('classifies transient network errors vs permanent license/auth errors', () => {
  assert.equal(isNetworkErrorMessage(new Error('Failed to fetch')), true);
  assert.equal(isNetworkErrorMessage(new Error('client is offline')), true);
  assert.equal(isNetworkErrorMessage(new Error('Could not reach Cloud Firestore backend. Backend unreachable')), true);
  assert.equal(isNetworkErrorMessage(new Error('Failed to get document because the client is offline')), true);
  assert.equal(isPermanentAuthOrLicenseError(new Error('permission-denied')), true);
  assert.equal(isPermanentAuthOrLicenseError(new Error('انتهت صلاحية تفعيل النظام')), true);
  assert.equal(isPermanentAuthOrLicenseError(new Error('Failed to fetch')), false);
});

test('applyPendingOpsToAppState replays settings, employees, tax, room CRUD, undo, and playConfig without duplicates', () => {
  const base = makeBaseState([makeRoom({ id: 'room_2', rowIndex: 2, number: '101', status: 'متاحة' })]);

  const ops: OfflineOperation[] = [
    makeOp({
      id: 'op_set',
      idempotencyKey: 'idem_set',
      type: 'updateHotelSettings',
      createdAt: 100,
      payload: { hotelName: 'RTM Grand', hotelPhone: '07701234567' },
    }),
    makeOp({
      id: 'op_emp_add',
      idempotencyKey: 'idem_emp_add',
      type: 'addEmployee',
      createdAt: 200,
      payload: { empId: 'emp_1', name: 'Hasan', salary: 500000 },
    }),
    makeOp({
      id: 'op_emp_sal',
      idempotencyKey: 'idem_emp_sal',
      type: 'updateEmployeeSalary',
      createdAt: 300,
      payload: { empId: 'emp_1', employeeName: 'Hasan', salary: 650000 },
    }),
    makeOp({
      id: 'op_emp_upd',
      idempotencyKey: 'idem_emp_upd',
      type: 'updateEmployee',
      createdAt: 400,
      payload: { empId: 'emp_1', originalName: 'Hasan', newName: 'Hassan' },
    }),
    makeOp({
      id: 'op_tax',
      idempotencyKey: 'idem_tax',
      type: 'updateTaxPercent',
      createdAt: 500,
      payload: { taxPercent: 10 },
    }),
    makeOp({
      id: 'op_room_add',
      idempotencyKey: 'idem_room_add',
      type: 'addRoom',
      createdAt: 600,
      payload: { rowIndex: 3, roomId: 'room_3', number: '102', type: 'ثلاثية', beds: '3' },
    }),
    makeOp({
      id: 'op_room_upd',
      idempotencyKey: 'idem_room_upd',
      type: 'updateRoom',
      createdAt: 700,
      payload: { rowIndex: 3, number: '102A', type: 'رباعية', beds: '4', isMaintenance: true },
    }),
    makeOp({
      id: 'op_play',
      idempotencyKey: 'idem_play',
      type: 'savePlayConfig',
      createdAt: 800,
      payload: {
        playConfig: {
          packageName: 'com.rtm.hotel',
          sha256Fingerprints: [],
          appName: 'RTM لإدارة الفنادق',
          shortName: 'RTM',
          versionName: '1.0.1',
        },
      },
    }),
    makeOp({
      id: 'op_undo',
      idempotencyKey: 'idem_undo',
      type: 'restoreUndoSnapshot',
      createdAt: 900,
      payload: {
        undoPayload: {
          type: 'room_snapshot',
          roomSnapshot: {
            rowIndex: 2,
            room: makeRoom({ id: 'room_2', rowIndex: 2, number: '101', status: 'مشغولة', guestName: 'Restored' }),
          },
        },
      },
    }),
  ];

  const projected = applyPendingOpsToAppState(base, ops);
  assert.equal(projected.hotelName, 'RTM Grand');
  assert.equal(projected.hotelPhone, '07701234567');
  assert.equal(projected.employees.length, 1);
  assert.equal(projected.employees[0].name, 'Hassan');
  assert.equal(projected.employees[0].salary, 650000);
  assert.equal(projected.taxPercent, 10);
  assert.equal(projected.rooms.length, 2);
  assert.equal(projected.rooms.find((r) => r.rowIndex === 3)?.number, '102A');
  assert.equal(projected.rooms.find((r) => r.rowIndex === 3)?.status, 'تحت الصيانة');
  assert.equal(projected.rooms.find((r) => r.rowIndex === 2)?.guestName, 'Restored');
  assert.equal(projected.playConfig?.shortName, 'RTM');

  // Re-applying addEmployee / addRoom must not duplicate entries
  const reapplied = applyPendingOpsToAppState(projected, [ops[1], ops[5]]);
  assert.equal(reapplied.employees.length, 1);
  assert.equal(reapplied.rooms.length, 2);

  // deleteEmployee and deleteRoom work cleanly
  const afterDeletes = applyPendingOpsToAppState(projected, [
    makeOp({ id: 'op_ed', idempotencyKey: 'k_ed', type: 'deleteEmployee', createdAt: 1000, payload: { empId: 'emp_1', name: 'Hassan' } }),
    makeOp({ id: 'op_rd', idempotencyKey: 'k_rd', type: 'deleteRoom', createdAt: 1001, payload: { rowIndex: 3 } }),
  ]);
  assert.equal(afterDeletes.employees.length, 0);
  assert.equal(afterDeletes.rooms.length, 1);
});

