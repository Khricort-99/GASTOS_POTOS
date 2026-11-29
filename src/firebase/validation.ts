import {
  CURRENCY_CONFIG,
  EXPENSE_CATEGORIES,
  type CurrencyCode,
  type Expense,
  type ExpenseCategory,
  type Partner,
  type PaymentRecord,
} from '../types/finance';

// Verbatim synchronized bounds matching firebase-blueprint.json and firestore.rules
export const BLUEPRINT_LIMITS = {
  ID_MAX_LENGTH: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  INVITE_CODE_LENGTH: 8,
  INVITE_CODE_PATTERN: /^[A-Z0-9]{8}$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  DISPLAY_NAME_MAX_LENGTH: 80,
  HOUSEHOLD_NAME_MAX_LENGTH: 80,
  TITLE_MAX_LENGTH: 120,
  NOTE_MAX_LENGTH: 160,
  MAX_AMOUNT: 1_000_000_000_000,
  MAX_INSTALLMENTS: 60,
} as const;

export function isValidDocumentId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= BLUEPRINT_LIMITS.ID_MAX_LENGTH &&
    BLUEPRINT_LIMITS.ID_PATTERN.test(id)
  );
}

export function isValidInviteCode(code: unknown): code is string {
  return (
    typeof code === 'string' &&
    code.length === BLUEPRINT_LIMITS.INVITE_CODE_LENGTH &&
    BLUEPRINT_LIMITS.INVITE_CODE_PATTERN.test(code)
  );
}

export function normalizeInviteCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, BLUEPRINT_LIMITS.INVITE_CODE_LENGTH);
}

export function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < BLUEPRINT_LIMITS.INVITE_CODE_LENGTH; i++) {
    result += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  }
  return result;
}

export function sanitizeDisplayName(raw: string | null | undefined): string {
  const clean = (raw || 'Usuario').trim().slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX_LENGTH);
  return clean.length > 0 ? clean : 'Usuario';
}

export function sanitizeTitle(raw: string): string {
  const clean = raw.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX_LENGTH);
  return clean.length > 0 ? clean : 'Gasto';
}

export function sanitizeNote(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const clean = raw.trim().slice(0, BLUEPRINT_LIMITS.NOTE_MAX_LENGTH);
  return clean.length > 0 ? clean : undefined;
}

export function clampAmount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(BLUEPRINT_LIMITS.MAX_AMOUNT, Math.max(0, Math.round(value * 100) / 100));
}

export function isValidCategory(cat: unknown): cat is ExpenseCategory {
  return typeof cat === 'string' && (EXPENSE_CATEGORIES as readonly string[]).includes(cat);
}

export function isValidCurrency(cur: unknown): cur is CurrencyCode {
  return typeof cur === 'string' && cur in CURRENCY_CONFIG;
}

export function isValidPartner(p: unknown): p is Partner {
  return p === 'el' || p === 'ella';
}

/**
 * Sanitizes an Expense into a strictly blueprint-compliant Firestore create payload
 * (no undefined fields, bounded strings/numbers, exact allowed keyset).
 */
export function buildSafeExpensePayload(
  expense: Expense,
  householdId: string,
  uid: string
): Record<string, unknown> {
  const totalAmount = Math.max(1, clampAmount(expense.totalAmount));
  const elShareAmount = Math.min(totalAmount, clampAmount(expense.elShareAmount));
  const ellaShareAmount = Math.max(0, Math.round((totalAmount - elShareAmount) * 100) / 100);
  const elPaidAmount = Math.min(totalAmount, clampAmount(expense.elPaidAmount));
  const ellaPaidAmount = Math.min(
    Math.max(0, Math.round((totalAmount - elPaidAmount) * 100) / 100),
    clampAmount(expense.ellaPaidAmount)
  );
  const installmentCount = expense.isInstallment
    ? Math.max(2, Math.min(BLUEPRINT_LIMITS.MAX_INSTALLMENTS, Math.floor(expense.installmentCount)))
    : 1;

  const payload: Record<string, unknown> = {
    id: expense.id,
    householdId,
    title: sanitizeTitle(expense.title),
    category: isValidCategory(expense.category) ? expense.category : 'Otros',
    totalAmount,
    paidBy: isValidPartner(expense.paidBy) ? expense.paidBy : 'ella',
    splitMode: expense.splitMode === 'custom' ? 'custom' : '50/50',
    elShareAmount,
    ellaShareAmount,
    date: BLUEPRINT_LIMITS.DATE_PATTERN.test(expense.date) ? expense.date : '2026-01-01',
    isInstallment: Boolean(expense.isInstallment),
    installmentCount,
    elPaidAmount,
    ellaPaidAmount,
    createdBy: uid,
  };

  if (typeof expense.isSample === 'boolean') {
    payload.isSample = expense.isSample;
  }

  return payload;
}

/**
 * Sanitizes a PaymentRecord into a strictly blueprint-compliant Firestore create payload.
 */
export function buildSafePaymentPayload(
  payment: PaymentRecord,
  householdId: string,
  uid: string
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: payment.id,
    householdId,
    expenseId: payment.expenseId,
    expenseTitle: sanitizeTitle(payment.expenseTitle),
    category: isValidCategory(payment.category) ? payment.category : 'Otros',
    amount: Math.max(0.01, clampAmount(payment.amount)),
    paidBy: isValidPartner(payment.paidBy) ? payment.paidBy : 'el',
    date: BLUEPRINT_LIMITS.DATE_PATTERN.test(payment.date) ? payment.date : '2026-01-01',
    installmentNumber:
      typeof payment.installmentNumber === 'number'
        ? Math.max(1, Math.min(BLUEPRINT_LIMITS.MAX_INSTALLMENTS, Math.floor(payment.installmentNumber)))
        : null,
    installmentTotal:
      typeof payment.installmentTotal === 'number'
        ? Math.max(1, Math.min(BLUEPRINT_LIMITS.MAX_INSTALLMENTS, Math.floor(payment.installmentTotal)))
        : null,
    createdBy: uid,
  };

  const cleanNote = sanitizeNote(payment.note);
  if (cleanNote !== undefined) {
    payload.note = cleanNote;
  }
  if (typeof payment.isSample === 'boolean') {
    payload.isSample = payment.isSample;
  }

  return payload;
}

// =========================================================================
// Rule-Mirroring Policy Evaluator (Used by firestore.rules.test.ts for TDD)
// =========================================================================
export interface SimulatedRequest {
  auth: { uid: string; emailVerified: boolean } | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  collection: 'users' | 'inviteCodes' | 'households' | 'members' | 'expenses' | 'payments';
  docId?: string;
  householdId?: string;
  incoming?: Record<string, unknown>;
  existing?: Record<string, unknown>;
  isMember?: boolean;
  inviteMatchesHousehold?: boolean;
  referencedExpenseExists?: boolean;
  serverTimeMatches?: boolean;
}

const EXPENSE_REQUIRED = [
  'id', 'householdId', 'title', 'category', 'totalAmount', 'paidBy', 'splitMode',
  'elShareAmount', 'ellaShareAmount', 'date', 'isInstallment', 'installmentCount',
  'elPaidAmount', 'ellaPaidAmount', 'createdBy', 'createdAt', 'updatedAt',
];
const EXPENSE_ALLOWED = [...EXPENSE_REQUIRED, 'isSample'];

const PAYMENT_REQUIRED = [
  'id', 'householdId', 'expenseId', 'expenseTitle', 'category',
  'amount', 'paidBy', 'date', 'createdBy', 'createdAt',
];
const PAYMENT_ALLOWED = [...PAYMENT_REQUIRED, 'installmentNumber', 'installmentTotal', 'note', 'isSample'];

function hasExactKeyBounds(obj: Record<string, unknown>, req: string[], allowed: string[]): boolean {
  const keys = Object.keys(obj);
  return req.every((k) => keys.includes(k)) && keys.every((k) => allowed.includes(k));
}

export function evaluateSecurityPolicy(req: SimulatedRequest): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!req.auth || !req.auth.emailVerified) {
    return 'PERMISSION_DENIED';
  }

  if (req.collection === 'users') {
    if (req.operation === 'list' || req.operation === 'delete') return 'PERMISSION_DENIED';
    if (!isValidDocumentId(req.docId) || req.docId !== req.auth.uid) return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  if (req.collection === 'members') {
    if (req.operation === 'create') {
      const data = req.incoming ?? {};
      if (!isValidDocumentId(req.householdId) || !isValidDocumentId(req.docId)) return 'PERMISSION_DENIED';
      if (req.docId !== req.auth.uid || data.uid !== req.auth.uid) return 'PERMISSION_DENIED';
      if (data.role === 'partner') {
        if (!isValidInviteCode(data.inviteCodeUsed) || !req.inviteMatchesHousehold) {
          return 'PERMISSION_DENIED';
        }
        return 'ALLOW';
      }
      if (data.role === 'owner') {
        return 'inviteCodeUsed' in data ? 'PERMISSION_DENIED' : 'ALLOW';
      }
      return 'PERMISSION_DENIED';
    }
    return req.isMember ? 'ALLOW' : 'PERMISSION_DENIED';
  }

  if (req.collection === 'expenses') {
    if (!isValidDocumentId(req.householdId) || !req.isMember) return 'PERMISSION_DENIED';
    if (req.operation === 'list') return 'ALLOW';
    if (!isValidDocumentId(req.docId)) return 'PERMISSION_DENIED';
    if (req.operation === 'get' || req.operation === 'delete') return 'ALLOW';

    const data = req.incoming ?? {};
    if (!hasExactKeyBounds(data, EXPENSE_REQUIRED, EXPENSE_ALLOWED)) return 'PERMISSION_DENIED';
    if (data.id !== req.docId || data.householdId !== req.householdId) return 'PERMISSION_DENIED';
    if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > BLUEPRINT_LIMITS.TITLE_MAX_LENGTH) {
      return 'PERMISSION_DENIED';
    }
    if (typeof data.totalAmount !== 'number' || data.totalAmount <= 0 || data.totalAmount > BLUEPRINT_LIMITS.MAX_AMOUNT) {
      return 'PERMISSION_DENIED';
    }
    if (typeof data.elPaidAmount !== 'number' || data.elPaidAmount < 0) return 'PERMISSION_DENIED';
    if (typeof data.ellaPaidAmount !== 'number' || data.ellaPaidAmount < 0) return 'PERMISSION_DENIED';
    if (data.elPaidAmount + data.ellaPaidAmount > data.totalAmount + 0.05) return 'PERMISSION_DENIED';

    if (req.operation === 'create') {
      if (data.createdBy !== req.auth.uid) return 'PERMISSION_DENIED';
      if (!req.serverTimeMatches) return 'PERMISSION_DENIED';
      return 'ALLOW';
    }

    if (req.operation === 'update') {
      const prev = req.existing ?? {};
      if (data.createdBy !== prev.createdBy || data.createdAt !== prev.createdAt || !req.serverTimeMatches) {
        return 'PERMISSION_DENIED';
      }
      const changed = Object.keys(data).filter((k) => data[k] !== prev[k]);
      const allowedUpdateKeys = ['elPaidAmount', 'ellaPaidAmount', 'updatedAt'];
      if (!changed.every((k) => allowedUpdateKeys.includes(k))) return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
  }

  if (req.collection === 'payments') {
    if (!isValidDocumentId(req.householdId) || !req.isMember) return 'PERMISSION_DENIED';
    if (req.operation === 'list') return 'ALLOW';
    if (!isValidDocumentId(req.docId)) return 'PERMISSION_DENIED';
    if (req.operation === 'update') return 'PERMISSION_DENIED';
    if (req.operation === 'get' || req.operation === 'delete') return 'ALLOW';

    const data = req.incoming ?? {};
    if (!hasExactKeyBounds(data, PAYMENT_REQUIRED, PAYMENT_ALLOWED)) return 'PERMISSION_DENIED';
    if (data.createdBy !== req.auth.uid || !req.serverTimeMatches) return 'PERMISSION_DENIED';
    if (!req.referencedExpenseExists) return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  return 'PERMISSION_DENIED';
}
