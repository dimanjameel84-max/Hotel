import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPin, verifyPin } from './crypto.ts';
import {
  FOURTH_ATTEMPT_COOLDOWN_SEC,
  getPinAttemptStatus,
  recordPinFailure,
  recordPinSuccess,
  resetAllPinAttempts,
  resetPinAttemptsForScope,
  THIRD_ATTEMPT_COOLDOWN_SEC,
} from './pinAttemptLimiter.ts';
import {
  buildUpdatedTrustedBrowserRecord,
  hasTrustedAccountForRole,
  isRevokedByCentralRecord,
  isTrustedBrowserRecordValid,
  parseAndValidateTrustedBrowserRecord,
  parseTrustedBrowserEntry,
  serializeTrustedBrowserEntry,
} from './sessionPersistence.ts';

test('PIN attempt limiter enforces 2 normal, 3rd=20s, 4th=35s, then blocked', () => {
  resetAllPinAttempts();
  const base = 1_000_000;

  // Attempt 1 -> normal
  let st = recordPinFailure('verify', 'ali', base);
  assert.equal(st.failedCount, 1);
  assert.equal(st.isCoolingDown, false);
  assert.equal(st.isBlocked, false);
  assert.equal(st.isDisabled, false);

  // Attempt 2 -> normal
  st = recordPinFailure('verify', 'ali', base + 1000);
  assert.equal(st.failedCount, 2);
  assert.equal(st.isCoolingDown, false);
  assert.equal(st.isBlocked, false);

  // Attempt 3 -> 20s cooldown
  st = recordPinFailure('verify', 'ali', base + 2000);
  assert.equal(st.failedCount, 3);
  assert.equal(st.isCoolingDown, true);
  assert.equal(st.remainingSeconds, THIRD_ATTEMPT_COOLDOWN_SEC);
  assert.equal(st.isBlocked, false);
  assert.equal(st.isDisabled, true);

  // During 20s cooldown -> cannot increment
  st = recordPinFailure('verify', 'ali', base + 5000);
  assert.equal(st.failedCount, 3);
  assert.equal(st.isCoolingDown, true);

  // After 20s expires -> allowed for attempt 4
  const afterThird = base + 2000 + THIRD_ATTEMPT_COOLDOWN_SEC * 1000;
  st = getPinAttemptStatus('verify', 'ali', afterThird);
  assert.equal(st.isCoolingDown, false);
  assert.equal(st.isBlocked, false);
  assert.equal(st.isDisabled, false);

  // Attempt 4 -> 35s cooldown
  st = recordPinFailure('verify', 'ali', afterThird + 1000);
  assert.equal(st.failedCount, 4);
  assert.equal(st.isCoolingDown, true);
  assert.equal(st.remainingSeconds, FOURTH_ATTEMPT_COOLDOWN_SEC);
  assert.equal(st.isBlocked, false);
  assert.equal(st.isDisabled, true);

  // After 35s expires -> permanently blocked for this session
  const afterFourth = afterThird + 1000 + FOURTH_ATTEMPT_COOLDOWN_SEC * 1000;
  st = getPinAttemptStatus('verify', 'ali', afterFourth);
  assert.equal(st.isCoolingDown, false);
  assert.equal(st.isBlocked, true);
  assert.equal(st.isDisabled, true);

  // Further failures remain blocked
  st = recordPinFailure('verify', 'ali', afterFourth + 10_000);
  assert.equal(st.failedCount, 4);
  assert.equal(st.isBlocked, true);
});

test('PIN attempts are isolated per employee and per scope', () => {
  resetAllPinAttempts();
  const base = 2_000_000;

  recordPinFailure('login', 'emp1', base);
  recordPinFailure('login', 'emp1', base + 100);
  recordPinFailure('login', 'emp1', base + 200);

  // Same employee in verify scope is independent
  assert.equal(getPinAttemptStatus('verify', 'emp1', base + 300).failedCount, 0);
  // Different employee in login scope is independent
  assert.equal(getPinAttemptStatus('login', 'emp2', base + 300).failedCount, 0);

  // Case-insensitive normalization
  assert.equal(getPinAttemptStatus('login', 'EMP1', base + 300).isCoolingDown, true);

  // Success resets only that scope+actor
  recordPinSuccess('verify', 'emp1');
  assert.equal(getPinAttemptStatus('login', 'emp1', base + 300).isCoolingDown, true);

  // Resetting verify scope does not reset login scope
  resetPinAttemptsForScope('verify');
  assert.equal(getPinAttemptStatus('login', 'emp1', base + 300).isCoolingDown, true);
});

test('trusted browser record binds strictly to deviceId, hotelId, uid, role, and account name', () => {
  const devA = 'dev_0123456789abcdef';
  const devB = 'dev_fedcba9876543210';
  const now = 1_700_000_000_000;

  // Save Admin on browser A
  let rec = buildUpdatedTrustedBrowserRecord(null, {
    deviceId: devA,
    hotelId: 'hotel_1',
    uid: 'uid_owner_1',
    email: 'owner@hotel1.com',
    role: 'ADMIN',
    name: 'Admin',
    epoch: 1,
    now,
  });

  // Valid for same browser/hotel/uid/role
  assert.equal(
    isTrustedBrowserRecordValid(rec, {
      deviceId: devA,
      hotelId: 'hotel_1',
      uid: 'uid_owner_1',
      role: 'ADMIN',
      name: 'Admin',
    }),
    true
  );

  // Denied for new/unregistered browser B
  assert.equal(
    isTrustedBrowserRecordValid(rec, {
      deviceId: devB,
      hotelId: 'hotel_1',
      uid: 'uid_owner_1',
      role: 'ADMIN',
      name: 'Admin',
    }),
    false
  );

  // Denied for different hotel
  assert.equal(
    isTrustedBrowserRecordValid(rec, {
      deviceId: devA,
      hotelId: 'hotel_2',
      uid: 'uid_owner_1',
      role: 'ADMIN',
      name: 'Admin',
    }),
    false
  );

  // Denied for different Google uid
  assert.equal(
    isTrustedBrowserRecordValid(rec, {
      deviceId: devA,
      hotelId: 'hotel_1',
      uid: 'uid_other',
      role: 'ADMIN',
      name: 'Admin',
    }),
    false
  );

  // Employee cannot piggyback on Admin-only trust
  assert.equal(hasTrustedAccountForRole(rec, 'EMP', 'Ali'), false);

  // Add Employee Ali on same browser without wiping Admin
  rec = buildUpdatedTrustedBrowserRecord(rec, {
    deviceId: devA,
    hotelId: 'hotel_1',
    uid: 'uid_owner_1',
    role: 'EMP',
    name: 'Ali',
    epoch: 1,
    now: now + 5000,
  });
  assert.equal(hasTrustedAccountForRole(rec, 'ADMIN', 'Admin'), true);
  assert.equal(hasTrustedAccountForRole(rec, 'EMP', 'Ali'), true);
  assert.equal(hasTrustedAccountForRole(rec, 'EMP', 'Omar'), false);

  // No plaintext passwords/hashes ever stored in serialized trust record
  const raw = JSON.stringify(rec);
  assert.equal(raw.includes('password'), false);
  assert.equal(raw.includes('pbkdf2'), false);
  assert.equal(parseAndValidateTrustedBrowserRecord(raw)?.accounts.length, 2);

  // Corrupted or tampered local JSON is rejected
  assert.equal(parseAndValidateTrustedBrowserRecord('{broken'), null);
  assert.equal(parseAndValidateTrustedBrowserRecord(JSON.stringify({ ...rec, deviceId: 'bad' })), null);
  assert.equal(parseAndValidateTrustedBrowserRecord(JSON.stringify({ ...rec, version: 99 })), null);
});

test('central revocation invalidates trusted browser via revokedBrowserIds or minTrustEpoch', () => {
  const devA = 'dev_0123456789abcdef';
  const rec = buildUpdatedTrustedBrowserRecord(null, {
    deviceId: devA,
    hotelId: 'hotel_1',
    uid: 'uid_1',
    role: 'ADMIN',
    name: 'Admin',
    epoch: 1,
    now: 1_700_000_000_000,
  });

  // Not revoked initially
  assert.equal(
    isRevokedByCentralRecord(rec, { trustedBrowsers: [], revokedBrowserIds: [], minTrustEpoch: 1 }),
    false
  );

  // Revoked explicitly by deviceId
  assert.equal(
    isRevokedByCentralRecord(rec, { revokedBrowserIds: [devA], minTrustEpoch: 0 }),
    true
  );

  // Revoked globally by bumped minTrustEpoch
  assert.equal(
    isRevokedByCentralRecord(rec, { revokedBrowserIds: [], minTrustEpoch: 2 }),
    true
  );

  // Stale epoch rejected when server has higher epoch entry for same device (re-trust after revoke)
  const newerEntry = serializeTrustedBrowserEntry({
    deviceId: devA,
    epoch: 2,
    savedAt: 1_700_000_010_000,
    lastVerifiedAt: 1_700_000_020_000,
    label: 'Chrome / Windows',
    accounts: [{ role: 'ADMIN', name: 'Admin' }],
  });
  assert.equal(
    isRevokedByCentralRecord(rec, { trustedBrowsers: [newerEntry], revokedBrowserIds: [], minTrustEpoch: 0 }),
    true
  );

  // Round-trip serialization preserves label and Arabic employee names within 220 char bound
  const entry = serializeTrustedBrowserEntry({
    deviceId: devA,
    epoch: 3,
    savedAt: 1_700_000_010_000,
    lastVerifiedAt: 1_700_000_020_000,
    label: 'Chrome / Android',
    accounts: [
      { role: 'ADMIN', name: 'Admin' },
      { role: 'EMP', name: 'أحمد' },
    ],
  });
  assert.equal(entry.length <= 220, true);
  const parsed = parseTrustedBrowserEntry(entry);
  assert.equal(parsed?.deviceId, devA);
  assert.equal(parsed?.epoch, 3);
  assert.equal(parsed?.label, 'Chrome / Android');
  assert.deepEqual(parsed?.accounts, [
    { role: 'ADMIN', name: 'Admin' },
    { role: 'EMP', name: 'أحمد' },
  ]);
});

test('offline PIN verification uses salted PBKDF2 hash and rejects wrong or empty PINs', async () => {
  const adminHash = await hashPin('4829');
  const empHash = await hashPin('7315');

  assert.equal(adminHash.startsWith('pbkdf2$'), true);
  assert.equal(adminHash.includes('4829'), false);

  // Admin accepts Admin PIN only; Employee accepts Employee PIN only
  assert.equal(await verifyPin(adminHash, '4829'), true);
  assert.equal(await verifyPin(adminHash, '7315'), false);
  assert.equal(await verifyPin(adminHash, '0000'), false);
  assert.equal(await verifyPin(adminHash, ''), false);

  assert.equal(await verifyPin(empHash, '7315'), true);
  assert.equal(await verifyPin(empHash, '4829'), false);
  assert.equal(await verifyPin(empHash, ''), false);
});

