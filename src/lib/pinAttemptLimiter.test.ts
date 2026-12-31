import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FOURTH_ATTEMPT_COOLDOWN_SEC,
  getPinAttemptStatus,
  recordPinFailure,
  recordPinSuccess,
  resetAllPinAttempts,
  resetPinAttemptsForScope,
  THIRD_ATTEMPT_COOLDOWN_SEC,
} from './pinAttemptLimiter.ts';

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
