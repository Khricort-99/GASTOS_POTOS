import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSafeExpensePayload,
  evaluateSecurityPolicy,
} from './src/firebase/validation';

const VALID_EXPENSE_BASE = {
  id: 'exp_101',
  householdId: 'hh_couple_1',
  title: 'Sofá seccional',
  category: 'Hogar',
  totalAmount: 540000,
  paidBy: 'ella',
  splitMode: '50/50',
  elShareAmount: 270000,
  ellaShareAmount: 270000,
  date: '2026-11-28',
  isInstallment: true,
  installmentCount: 6,
  elPaidAmount: 0,
  ellaPaidAmount: 0,
  createdBy: 'uid_owner',
  createdAt: 'SERVER_TIME',
  updatedAt: 'SERVER_TIME',
};

test('Dirty Dozen #1: Identity Spoofing on expense create is denied', () => {
  const res = evaluateSecurityPolicy({
    auth: { uid: 'uid_attacker', emailVerified: true },
    operation: 'create',
    collection: 'expenses',
    householdId: 'hh_couple_1',
    docId: 'exp_101',
    isMember: true,
    serverTimeMatches: true,
    incoming: { ...VALID_EXPENSE_BASE, createdBy: 'uid_victim' },
  });
  assert.equal(res, 'PERMISSION_DENIED');
});

test('Dirty Dozen #2: Shadow / Ghost Field Injection is denied', () => {
  const res = evaluateSecurityPolicy({
    auth: { uid: 'uid_owner', emailVerified: true },
    operation: 'create',
    collection: 'expenses',
    householdId: 'hh_couple_1',
    docId: 'exp_101',
    isMember: true,
    serverTimeMatches: true,
    incoming: { ...VALID_EXPENSE_BASE, isAdmin: true },
  });
  assert.equal(res, 'PERMISSION_DENIED');
});

test('Dirty Dozen #3: Unverified email bypass is denied', () => {
  const res = evaluateSecurityPolicy({
    auth: { uid: 'uid_owner', emailVerified: false },
    operation: 'create',
    collection: 'users',
    docId: 'uid_owner',
  });
  assert.equal(res, 'PERMISSION_DENIED');
});

test('Dirty Dozen #4: PII / Profile Cross-Read is denied', () => {
  const res = evaluateSecurityPolicy({
    auth: { uid: 'uid_attacker', emailVerified: true },
    operation: 'get',
    collection: 'users',
    docId: 'uid_victim',
  });
  assert.equal(res, 'PERMISSION_DENIED');
});

test('Dirty Dozen #5: ID Poisoning (>128 chars or invalid chars) is denied', () => {
  const longId = 'a'.repeat(160);
  const res = evaluateSecurityPolicy({
    auth: { uid: 'uid_owner', emailVerified: true },
    operation: 'create',
    collection: 'expenses',
    householdId: 'hh_couple_1',
    docId: longId,
    isMember: true,
    serverTimeMatches: true,
    incoming: { ...VALID_EXPENSE_BASE, id: longId },
  });
  assert.equal(res, 'PERMISSION_DENIED');
});

test('Dirty Dozen #6: Oversized string DoW (>120 chars title) is denied', () => {
  const res = evaluateSecurityPolicy({
    auth: { uid: 'uid_owner', emailVerified: true },
    operation: 'create',
    collection: 'expenses',
    householdId: 'hh_couple_1',
    docId: 'exp_101',
    isMember: true,
    serverTimeMatches: true,
    incoming: { ...VALID_EXPENSE_BASE, title: 'X'.repeat(500) },
  });
  assert.equal(res, 'PERMISSION_DENIED');
});

test('Dirty Dozen #7: Value Poisoning on allowed update key is denied', () => {
  const res = evaluateSecurityPolicy({
    auth: { uid: 'uid_owner', emailVerified: true },
    operation: 'update',
    collection: 'expenses',
    householdId: 'hh_couple_1',
    docId: 'exp_101',
    isMember: true,
    serverTimeMatches: true,
    existing: VALID_EXPENSE_BASE,
    incoming: { ...VALID_EXPENSE_BASE, elPaidAmount: -500 },
  });
  assert.equal(res, 'PERMISSION_DENIED');
});

test('Dirty Dozen #8: Immutable field tampering during update is denied', () => {
  const res = evaluateSecurityPolicy({
    auth: { uid: 'uid_owner', emailVerified: true },
    operation: 'update',
    collection: 'expenses',
    householdId: 'hh_couple_1',
    docId: 'exp_101',
    isMember: true,
    serverTimeMatches: true,
    existing: VALID_EXPENSE_BASE,
    incoming: { ...VALID_EXPENSE_BASE, totalAmount: 1, updatedAt: 'SERVER_TIME_2' },
  });
  assert.equal(res, 'PERMISSION_DENIED');
});

test('Dirty Dozen #9: Fake client timestamp on payment create is denied', () => {
  const res = evaluateSecurityPolicy({
    auth: { uid: 'uid_owner', emailVerified: true },
    operation: 'create',
    collection: 'payments',
    householdId: 'hh_couple_1',
    docId: 'pay_1',
    isMember: true,
    referencedExpenseExists: true,
    serverTimeMatches: false,
    incoming: {
      id: 'pay_1',
      householdId: 'hh_couple_1',
      expenseId: 'exp_101',
      expenseTitle: 'Sofá seccional',
      category: 'Hogar',
      amount: 90000,
      paidBy: 'el',
      date: '2026-11-28',
      createdBy: 'uid_owner',
      createdAt: '2020-01-01',
    },
  });
  assert.equal(res, 'PERMISSION_DENIED');
});

test('Dirty Dozen #10: Orphan payment pointing to missing expense is denied', () => {
  const res = evaluateSecurityPolicy({
    auth: { uid: 'uid_owner', emailVerified: true },
    operation: 'create',
    collection: 'payments',
    householdId: 'hh_couple_1',
    docId: 'pay_orphan',
    isMember: true,
    referencedExpenseExists: false,
    serverTimeMatches: true,
    incoming: {
      id: 'pay_orphan',
      householdId: 'hh_couple_1',
      expenseId: 'exp_nonexistent',
      expenseTitle: 'Fantasma',
      category: 'Otros',
      amount: 50000,
      paidBy: 'el',
      date: '2026-11-28',
      createdBy: 'uid_owner',
      createdAt: 'SERVER_TIME',
    },
  });
  assert.equal(res, 'PERMISSION_DENIED');
});

test('Dirty Dozen #11: Unauthorized household join with forged invite code is denied', () => {
  const res = evaluateSecurityPolicy({
    auth: { uid: 'uid_attacker', emailVerified: true },
    operation: 'create',
    collection: 'members',
    householdId: 'hh_couple_1',
    docId: 'uid_attacker',
    inviteMatchesHousehold: false,
    incoming: {
      uid: 'uid_attacker',
      displayName: 'Intruso',
      role: 'partner',
      inviteCodeUsed: 'FAKE0000',
      joinedAt: 'SERVER_TIME',
    },
  });
  assert.equal(res, 'PERMISSION_DENIED');
});

test('Dirty Dozen #12: Cross-household list scraping by non-member is denied', () => {
  const res = evaluateSecurityPolicy({
    auth: { uid: 'uid_attacker', emailVerified: true },
    operation: 'list',
    collection: 'expenses',
    householdId: 'hh_victim_99',
    isMember: false,
  });
  assert.equal(res, 'PERMISSION_DENIED');
});

test('Defensive payload builder sanitizes oversized titles and clamps amounts cleanly', () => {
  const payload = buildSafeExpensePayload(
    {
      id: 'exp_clean_1',
      title: 'A'.repeat(250),
      category: 'Hogar',
      totalAmount: 100000,
      paidBy: 'ella',
      splitMode: '50/50',
      elShareAmount: 50000,
      ellaShareAmount: 50000,
      date: '2026-11-28',
      isInstallment: true,
      installmentCount: 99,
      elPaidAmount: 150000,
      ellaPaidAmount: 0,
      createdAt: new Date().toISOString(),
    },
    'hh_couple_1',
    'uid_owner'
  );

  assert.equal((payload.title as string).length, 120);
  assert.equal(payload.installmentCount, 60);
  assert.equal(payload.elPaidAmount, 100000);
});
