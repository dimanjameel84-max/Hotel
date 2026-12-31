import assert from 'node:assert/strict';
import test from 'node:test';
import { predictNextRoomNumber } from './utils.ts';

test('predicts next sequential room number for standard R prefix patterns', () => {
  assert.equal(predictNextRoomNumber(['R101', 'R102', 'R311']), 'R312');
  assert.equal(predictNextRoomNumber(['R201', 'R202', 'R205']), 'R206');
  assert.equal(predictNextRoomNumber(['r105', ' r109 ']), 'R110');
});

test('supports alternate prefixes, plain numbers, and zero padding', () => {
  assert.equal(predictNextRoomNumber(['101', '102', '205']), '206');
  assert.equal(predictNextRoomNumber(['A-12', 'A-15']), 'A-16');
  assert.equal(predictNextRoomNumber(['F2-01', 'F2-09']), 'F2-10');
  assert.equal(predictNextRoomNumber(['R01', 'R02', 'R05']), 'R06');
});

test('handles deleted rooms, gaps, and mixed patterns using dominant prefix', () => {
  // Deleted R102 leaves a gap; still predicts after highest R number
  assert.equal(predictNextRoomNumber(['R101', 'R103', 'R104']), 'R105');
  // Dominant prefix R (2) wins over single VIP1
  assert.equal(predictNextRoomNumber(['R201', 'R205', 'VIP1']), 'R206');
  // Tie in prefix frequency picks higher numeric suffix
  assert.equal(predictNextRoomNumber(['A10', 'B25']), 'B26');
});

test('never hardcodes a fallback number when list is empty or non-numeric', () => {
  assert.equal(predictNextRoomNumber([]), '');
  assert.equal(predictNextRoomNumber(['', '   ', null, undefined]), '');
  assert.equal(predictNextRoomNumber(['SUITE-A', 'VIP-GOLD']), '');
});
