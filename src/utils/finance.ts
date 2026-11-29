import {
  CURRENCY_CONFIG,
  type CurrencyCode,
  type DashboardSummary,
  type Expense,
  type ExpenseCategory,
  type FinanceState,
  type Partner,
  type PaymentRecord,
  type SplitMode,
} from '../types/finance';

export const STATE_SCHEMA_VERSION = 1;

/**
 * Genera un identificador único corto sin depender de APIs externas.
 */
export function createId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  const stamp = Date.now().toString(36);
  return `${prefix}_${stamp}_${random}`;
}

/**
 * Devuelve la fecha actual en formato YYYY-MM-DD (zona local).
 */
export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formatea una fecha YYYY-MM-DD a texto legible en español (ej. "14 nov 2026").
 */
export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return isoDate;
  }
  const [year, month, day] = parts;
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Formatea montos con separadores de miles según la moneda configurada.
 */
export function formatCurrency(amount: number, currency: CurrencyCode = 'CLP'): string {
  const cfg = CURRENCY_CONFIG[currency] ?? CURRENCY_CONFIG.CLP;
  const safe = Number.isFinite(amount) ? amount : 0;
  const rounded = cfg.decimals === 0 ? Math.round(safe) : Math.round(safe * 100) / 100;
  const formattedNumber = new Intl.NumberFormat(cfg.locale, {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  }).format(Math.abs(rounded));
  const sign = rounded < 0 ? '-' : '';
  return `${sign}${cfg.symbol}${formattedNumber}`;
}

export function getPartnerLabel(partner: Partner): string {
  return partner === 'el' ? 'Él' : 'Ella';
}

export function getExpensePaidAmount(expense: Expense): number {
  return Math.min(expense.totalAmount, Math.max(0, expense.elPaidAmount + expense.ellaPaidAmount));
}

export function getExpensePendingAmount(expense: Expense): number {
  return Math.max(0, Math.round((expense.totalAmount - getExpensePaidAmount(expense)) * 100) / 100);
}

export function isExpenseSettled(expense: Expense): boolean {
  return getExpensePendingAmount(expense) <= 0.005;
}

/**
 * Calcula el valor base de cada cuota.
 */
export function getInstallmentAmount(totalAmount: number, installmentCount: number): number {
  const count = Math.max(1, Math.floor(installmentCount));
  return Math.round((totalAmount / count) * 100) / 100;
}

/**
 * Devuelve cuántas cuotas completas equivalen al monto ya abonado.
 */
export function getPaidInstallmentsCount(expense: Expense): number {
  if (!expense.isInstallment || expense.installmentCount <= 1) {
    return isExpenseSettled(expense) ? 1 : 0;
  }
  if (isExpenseSettled(expense)) {
    return expense.installmentCount;
  }
  const paid = getExpensePaidAmount(expense);
  const perInstallment = expense.totalAmount / expense.installmentCount;
  if (perInstallment <= 0) return 0;
  return Math.min(expense.installmentCount - 1, Math.floor((paid + 0.01) / perInstallment));
}

/**
 * Calcula el monto exacto para pagar la siguiente cuota pendiente (absorbiendo restos de redondeo).
 */
export function getNextInstallmentPaymentAmount(expense: Expense): number {
  const pending = getExpensePendingAmount(expense);
  if (pending <= 0) return 0;
  if (!expense.isInstallment || expense.installmentCount <= 1) {
    return pending;
  }
  const paidInstallments = getPaidInstallmentsCount(expense);
  const nextNumber = paidInstallments + 1;
  if (nextNumber >= expense.installmentCount) {
    return pending;
  }
  const targetCumulative = Math.round(((expense.totalAmount * nextNumber) / expense.installmentCount) * 100) / 100;
  const currentPaid = getExpensePaidAmount(expense);
  const needed = Math.round((targetCumulative - currentPaid) * 100) / 100;
  return Math.min(pending, Math.max(0, needed));
}

/**
 * Determina el pagador sugerido para una cuota o abono rápido en función de quién
 * tiene mayor saldo pendiente respecto a su participación en el gasto.
 */
export function getSuggestedPayer(expense: Expense): Partner {
  const elRemaining = expense.elShareAmount - expense.elPaidAmount;
  const ellaRemaining = expense.ellaShareAmount - expense.ellaPaidAmount;
  const otherPartner: Partner = expense.paidBy === 'el' ? 'ella' : 'el';

  if (Math.abs(elRemaining - ellaRemaining) < 0.01) {
    return otherPartner;
  }
  return elRemaining > ellaRemaining ? 'el' : 'ella';
}

/**
 * Calcula la participación exacta de Él y Ella a partir del modo de división.
 */
export function computeShares(
  totalAmount: number,
  splitMode: SplitMode,
  customElShare?: number
): { elShareAmount: number; ellaShareAmount: number } {
  const cleanTotal = Math.max(0, Math.round(totalAmount * 100) / 100);
  if (splitMode === '50/50') {
    const elHalf = Math.round((cleanTotal / 2) * 100) / 100;
    const ellaHalf = Math.round((cleanTotal - elHalf) * 100) / 100;
    return { elShareAmount: elHalf, ellaShareAmount: ellaHalf };
  }
  const clampedEl = Math.min(cleanTotal, Math.max(0, Math.round((customElShare ?? 0) * 100) / 100));
  const ella = Math.round((cleanTotal - clampedEl) * 100) / 100;
  return { elShareAmount: clampedEl, ellaShareAmount: ella };
}

/**
 * Calcula el resumen financiero global:
 * - Deuda Total Pendiente: suma exacta de todo lo que falta por pagar.
 * - Total Pagado / Abonado: suma histórica de todos los pagos aplicados.
 */
export function calculateDashboardSummary(expenses: Expense[]): DashboardSummary {
  let totalExpenses = 0;
  let totalPendingDebt = 0;
  let totalPaid = 0;
  let activeCount = 0;
  let settledCount = 0;

  for (const exp of expenses) {
    const paid = getExpensePaidAmount(exp);
    const pending = getExpensePendingAmount(exp);

    totalExpenses += exp.totalAmount;
    totalPaid += paid;
    totalPendingDebt += pending;

    if (pending <= 0.005) {
      settledCount += 1;
    } else {
      activeCount += 1;
    }
  }

  return {
    totalExpenses: Math.round(totalExpenses * 100) / 100,
    totalPendingDebt: Math.round(totalPendingDebt * 100) / 100,
    totalPaid: Math.round(totalPaid * 100) / 100,
    activeCount,
    settledCount,
  };
}

export interface CreateExpenseInput {
  title: string;
  category: ExpenseCategory;
  totalAmount: number;
  paidBy: Partner;
  splitMode: SplitMode;
  customElShare?: number;
  date: string;
  isInstallment: boolean;
  installmentCount?: number;
}

/**
 * Crea un nuevo gasto validado listo para agregarse al estado.
 */
export function createExpenseRecord(input: CreateExpenseInput): Expense {
  const title = input.title.trim();
  const totalAmount = Math.round(input.totalAmount * 100) / 100;
  const isInstallment = Boolean(input.isInstallment);
  const installmentCount = isInstallment ? Math.max(2, Math.floor(input.installmentCount ?? 2)) : 1;
  const { elShareAmount, ellaShareAmount } = computeShares(
    totalAmount,
    input.splitMode,
    input.customElShare
  );

  return {
    id: createId('exp'),
    title,
    category: input.category,
    totalAmount,
    paidBy: input.paidBy,
    splitMode: input.splitMode,
    elShareAmount,
    ellaShareAmount,
    date: input.date || getTodayISO(),
    isInstallment,
    installmentCount,
    elPaidAmount: 0,
    ellaPaidAmount: 0,
    createdAt: new Date().toISOString(),
  };
}

export interface ApplyPaymentInput {
  expenseId: string;
  amount: number;
  paidBy: Partner;
  date?: string;
  note?: string;
  isInstallmentPayment?: boolean;
}

/**
 * Aplica un abono o pago de cuota a un gasto, reduciendo la deuda pendiente y
 * generando el registro correspondiente en el historial.
 */
export function applyPaymentToState(
  expenses: Expense[],
  payments: PaymentRecord[],
  input: ApplyPaymentInput
): { expenses: Expense[]; payments: PaymentRecord[]; createdPayment: PaymentRecord | null } {
  const target = expenses.find((e) => e.id === input.expenseId);
  if (!target) {
    return { expenses, payments, createdPayment: null };
  }

  const pending = getExpensePendingAmount(target);
  if (pending <= 0 || input.amount <= 0) {
    return { expenses, payments, createdPayment: null };
  }

  const appliedAmount = Math.min(pending, Math.round(input.amount * 100) / 100);
  const prevPaidInstallments = getPaidInstallmentsCount(target);

  const updatedExpense: Expense = {
    ...target,
    elPaidAmount:
      input.paidBy === 'el'
        ? Math.round((target.elPaidAmount + appliedAmount) * 100) / 100
        : target.elPaidAmount,
    ellaPaidAmount:
      input.paidBy === 'ella'
        ? Math.round((target.ellaPaidAmount + appliedAmount) * 100) / 100
        : target.ellaPaidAmount,
  };

  const nextPaidInstallments = getPaidInstallmentsCount(updatedExpense);
  const installmentNumber = target.isInstallment
    ? input.isInstallmentPayment || nextPaidInstallments > prevPaidInstallments
      ? Math.min(target.installmentCount, Math.max(prevPaidInstallments + 1, nextPaidInstallments))
      : null
    : null;

  const createdPayment: PaymentRecord = {
    id: createId('pay'),
    expenseId: target.id,
    expenseTitle: target.title,
    category: target.category,
    amount: appliedAmount,
    paidBy: input.paidBy,
    date: input.date || getTodayISO(),
    installmentNumber,
    installmentTotal: target.isInstallment ? target.installmentCount : null,
    note: input.note?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  return {
    expenses: expenses.map((e) => (e.id === target.id ? updatedExpense : e)),
    payments: [createdPayment, ...payments],
    createdPayment,
  };
}

/**
 * Elimina un registro del historial con opción de revertir el saldo en el gasto asociado
 * o únicamente borrar el registro visual del historial.
 */
export function deletePaymentFromState(
  expenses: Expense[],
  payments: PaymentRecord[],
  paymentId: string,
  revertDebt: boolean
): { expenses: Expense[]; payments: PaymentRecord[]; removed: PaymentRecord | null } {
  const targetPayment = payments.find((p) => p.id === paymentId);
  if (!targetPayment) {
    return { expenses, payments, removed: null };
  }

  const nextPayments = payments.filter((p) => p.id !== paymentId);

  if (!revertDebt) {
    return { expenses, payments: nextPayments, removed: targetPayment };
  }

  const nextExpenses = expenses.map((exp) => {
    if (exp.id !== targetPayment.expenseId) return exp;
    if (targetPayment.paidBy === 'el') {
      return {
        ...exp,
        elPaidAmount: Math.max(0, Math.round((exp.elPaidAmount - targetPayment.amount) * 100) / 100),
      };
    }
    return {
      ...exp,
      ellaPaidAmount: Math.max(0, Math.round((exp.ellaPaidAmount - targetPayment.amount) * 100) / 100),
    };
  });

  return { expenses: nextExpenses, payments: nextPayments, removed: targetPayment };
}

/**
 * Elimina un gasto y opcionalmente sus registros asociados en el historial.
 */
export function deleteExpenseFromState(
  expenses: Expense[],
  payments: PaymentRecord[],
  expenseId: string
): { expenses: Expense[]; payments: PaymentRecord[] } {
  return {
    expenses: expenses.filter((e) => e.id !== expenseId),
    payments: payments.filter((p) => p.expenseId !== expenseId),
  };
}

/**
 * Datos de ejemplo iniciales coherentes (3 gastos + 3 pagos en historial).
 */
export function createSampleFinanceState(): FinanceState {
  const exp1Id = 'exp_sample_sofa';
  const exp2Id = 'exp_sample_viaje';
  const exp3Id = 'exp_sample_super';

  const expenses: Expense[] = [
    {
      id: exp1Id,
      title: 'Sofá seccional sala',
      category: 'Hogar',
      totalAmount: 540000,
      paidBy: 'ella',
      splitMode: '50/50',
      elShareAmount: 270000,
      ellaShareAmount: 270000,
      date: '2026-10-05',
      isInstallment: true,
      installmentCount: 6,
      elPaidAmount: 90000,
      ellaPaidAmount: 90000,
      createdAt: '2026-10-05T14:20:00.000Z',
      isSample: true,
    },
    {
      id: exp2Id,
      title: 'Escapada fin de semana',
      category: 'Viajes',
      totalAmount: 240000,
      paidBy: 'el',
      splitMode: '50/50',
      elShareAmount: 120000,
      ellaShareAmount: 120000,
      date: '2026-11-02',
      isInstallment: true,
      installmentCount: 3,
      elPaidAmount: 0,
      ellaPaidAmount: 80000,
      createdAt: '2026-11-02T11:00:00.000Z',
      isSample: true,
    },
    {
      id: exp3Id,
      title: 'Compra mensual supermercado',
      category: 'Supermercado',
      totalAmount: 110000,
      paidBy: 'ella',
      splitMode: 'custom',
      elShareAmount: 65000,
      ellaShareAmount: 45000,
      date: '2026-11-18',
      isInstallment: false,
      installmentCount: 1,
      elPaidAmount: 0,
      ellaPaidAmount: 0,
      createdAt: '2026-11-18T18:30:00.000Z',
      isSample: true,
    },
  ];

  const payments: PaymentRecord[] = [
    {
      id: 'pay_sample_3',
      expenseId: exp2Id,
      expenseTitle: 'Escapada fin de semana',
      category: 'Viajes',
      amount: 80000,
      paidBy: 'ella',
      date: '2026-11-15',
      installmentNumber: 1,
      installmentTotal: 3,
      note: 'Primera cuota transferencia',
      createdAt: '2026-11-15T16:00:00.000Z',
      isSample: true,
    },
    {
      id: 'pay_sample_2',
      expenseId: exp1Id,
      expenseTitle: 'Sofá seccional sala',
      category: 'Hogar',
      amount: 90000,
      paidBy: 'ella',
      date: '2026-11-05',
      installmentNumber: 2,
      installmentTotal: 6,
      note: 'Cuota noviembre',
      createdAt: '2026-11-05T10:15:00.000Z',
      isSample: true,
    },
    {
      id: 'pay_sample_1',
      expenseId: exp1Id,
      expenseTitle: 'Sofá seccional sala',
      category: 'Hogar',
      amount: 90000,
      paidBy: 'el',
      date: '2026-10-10',
      installmentNumber: 1,
      installmentTotal: 6,
      note: 'Cuota inicial',
      createdAt: '2026-10-10T09:30:00.000Z',
      isSample: true,
    },
  ];

  return {
    version: STATE_SCHEMA_VERSION,
    expenses,
    payments,
    preferences: {
      profile: 'ella',
      mode: 'light',
      currency: 'CLP',
    },
  };
}

/**
 * Valida y parsea un archivo JSON de respaldo antes de importarlo.
 */
export function parseBackupJson(rawJson: string): { ok: true; data: FinanceState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as Partial<FinanceState>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'El archivo no contiene un objeto JSON válido.' };
    }
    if (!Array.isArray(parsed.expenses) || !Array.isArray(parsed.payments)) {
      return { ok: false, error: 'El respaldo debe incluir listas válidas de gastos e historial.' };
    }

    const validExpenses: Expense[] = [];
    for (const item of parsed.expenses) {
      if (
        !item ||
        typeof item.id !== 'string' ||
        typeof item.title !== 'string' ||
        typeof item.totalAmount !== 'number' ||
        !Number.isFinite(item.totalAmount) ||
        item.totalAmount < 0 ||
        (item.paidBy !== 'el' && item.paidBy !== 'ella')
      ) {
        return { ok: false, error: 'Uno o más gastos del respaldo tienen un formato inválido.' };
      }
      validExpenses.push({
        id: item.id,
        title: item.title,
        category: item.category ?? 'Otros',
        totalAmount: item.totalAmount,
        paidBy: item.paidBy,
        splitMode: item.splitMode === 'custom' ? 'custom' : '50/50',
        elShareAmount: Number.isFinite(item.elShareAmount) ? item.elShareAmount : item.totalAmount / 2,
        ellaShareAmount: Number.isFinite(item.ellaShareAmount) ? item.ellaShareAmount : item.totalAmount / 2,
        date: typeof item.date === 'string' ? item.date : getTodayISO(),
        isInstallment: Boolean(item.isInstallment),
        installmentCount: Math.max(1, Math.floor(item.installmentCount || 1)),
        elPaidAmount: Number.isFinite(item.elPaidAmount) ? Math.max(0, item.elPaidAmount) : 0,
        ellaPaidAmount: Number.isFinite(item.ellaPaidAmount) ? Math.max(0, item.ellaPaidAmount) : 0,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
        isSample: Boolean(item.isSample),
      });
    }

    const validPayments: PaymentRecord[] = [];
    for (const pmt of parsed.payments) {
      if (
        !pmt ||
        typeof pmt.id !== 'string' ||
        typeof pmt.expenseId !== 'string' ||
        typeof pmt.amount !== 'number' ||
        !Number.isFinite(pmt.amount) ||
        pmt.amount <= 0 ||
        (pmt.paidBy !== 'el' && pmt.paidBy !== 'ella')
      ) {
        return { ok: false, error: 'Uno o más pagos del historial tienen un formato inválido.' };
      }
      validPayments.push({
        id: pmt.id,
        expenseId: pmt.expenseId,
        expenseTitle: typeof pmt.expenseTitle === 'string' ? pmt.expenseTitle : 'Gasto',
        category: pmt.category ?? 'Otros',
        amount: pmt.amount,
        paidBy: pmt.paidBy,
        date: typeof pmt.date === 'string' ? pmt.date : getTodayISO(),
        installmentNumber: typeof pmt.installmentNumber === 'number' ? pmt.installmentNumber : null,
        installmentTotal: typeof pmt.installmentTotal === 'number' ? pmt.installmentTotal : null,
        note: typeof pmt.note === 'string' ? pmt.note : undefined,
        createdAt: typeof pmt.createdAt === 'string' ? pmt.createdAt : new Date().toISOString(),
        isSample: Boolean(pmt.isSample),
      });
    }

    const prefs = parsed.preferences;
    const profile = prefs?.profile === 'el' ? 'el' : 'ella';
    const mode = prefs?.mode === 'dark' ? 'dark' : 'light';
    const currency =
      prefs?.currency && prefs.currency in CURRENCY_CONFIG ? prefs.currency : 'CLP';

    return {
      ok: true,
      data: {
        version: STATE_SCHEMA_VERSION,
        expenses: validExpenses,
        payments: validPayments,
        preferences: { profile, mode, currency },
      },
    };
  } catch {
    return { ok: false, error: 'No se pudo leer el archivo JSON. Verifica que no esté dañado.' };
  }
}
