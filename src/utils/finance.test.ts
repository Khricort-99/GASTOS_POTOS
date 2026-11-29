import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPaymentToState,
  calculateDashboardSummary,
  computeShares,
  createExpenseRecord,
  createSampleFinanceState,
  deletePaymentFromState,
  formatCurrency,
  getExpensePendingAmount,
  getNextInstallmentPaymentAmount,
  getPaidInstallmentsCount,
  getSuggestedPayer,
  parseBackupJson,
} from './finance';

test('calculates sample KPIs accurately', () => {
  const sample = createSampleFinanceState();
  const summary = calculateDashboardSummary(sample.expenses);

  // Pending: Sofá (360k) + Escapada (160k) + Supermercado (110k) = 630k
  assert.equal(summary.totalPendingDebt, 630000);
  // Paid: Sofá (180k) + Escapada (80k) = 260k
  assert.equal(summary.totalPaid, 260000);
  assert.equal(summary.totalExpenses, 890000);
  assert.equal(summary.activeCount, 3);
  assert.equal(summary.settledCount, 0);
});

test('computes 50/50 and custom shares without losing cents', () => {
  const half = computeShares(100001, '50/50');
  assert.equal(half.elShareAmount + half.ellaShareAmount, 100001);

  const custom = computeShares(150000, 'custom', 95000);
  assert.equal(custom.elShareAmount, 95000);
  assert.equal(custom.ellaShareAmount, 55000);
});

test('handles non-divisible installment payments and reaches exact zero balance', () => {
  let expenses = [
    createExpenseRecord({
      title: 'Seguro anual',
      category: 'Servicios',
      totalAmount: 100000,
      paidBy: 'ella',
      splitMode: '50/50',
      date: '2026-11-20',
      isInstallment: true,
      installmentCount: 3,
    }),
  ];
  let payments = [] as ReturnType<typeof createSampleFinanceState>['payments'];

  for (let i = 1; i <= 3; i++) {
    const exp = expenses[0];
    const nextAmount = getNextInstallmentPaymentAmount(exp);
    const payer = getSuggestedPayer(exp);
    const res = applyPaymentToState(expenses, payments, {
      expenseId: exp.id,
      amount: nextAmount,
      paidBy: payer,
      isInstallmentPayment: true,
    });
    expenses = res.expenses;
    payments = res.payments;
    assert.ok(res.createdPayment);
    assert.equal(res.createdPayment?.installmentNumber, i);
    assert.equal(getPaidInstallmentsCount(expenses[0]), i);
  }

  assert.equal(getExpensePendingAmount(expenses[0]), 0);
  const summary = calculateDashboardSummary(expenses);
  assert.equal(summary.totalPendingDebt, 0);
  assert.equal(summary.totalPaid, 100000);
  assert.equal(summary.settledCount, 1);
});

test('deletePaymentFromState supports both debt-reverting and visual-only deletion', () => {
  const sample = createSampleFinanceState();
  const paymentToDelete = sample.payments[0]; // Escapada 80.000 by ella

  // Visual-only delete keeps expense debt unchanged
  const visualRes = deletePaymentFromState(sample.expenses, sample.payments, paymentToDelete.id, false);
  assert.equal(visualRes.payments.length, sample.payments.length - 1);
  assert.equal(
    calculateDashboardSummary(visualRes.expenses).totalPendingDebt,
    630000
  );

  // Revert-debt delete restores the 80.000 back to pending debt
  const revertRes = deletePaymentFromState(sample.expenses, sample.payments, paymentToDelete.id, true);
  assert.equal(revertRes.payments.length, sample.payments.length - 1);
  assert.equal(
    calculateDashboardSummary(revertRes.expenses).totalPendingDebt,
    710000
  );
  assert.equal(
    calculateDashboardSummary(revertRes.expenses).totalPaid,
    180000
  );
});

test('parseBackupJson validates well-formed backups and rejects malformed JSON', () => {
  const sample = createSampleFinanceState();
  const serialized = JSON.stringify(sample);
  const okRes = parseBackupJson(serialized);
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.data.expenses.length, 3);
    assert.equal(okRes.data.payments.length, 3);
  }

  const badJson = parseBackupJson('{not-valid-json');
  assert.equal(badJson.ok, false);

  const missingArrays = parseBackupJson(JSON.stringify({ version: 1 }));
  assert.equal(missingArrays.ok, false);
});

test('formatCurrency formats CLP cleanly with dot separators', () => {
  assert.equal(formatCurrency(150000, 'CLP'), '$150.000');
  assert.equal(formatCurrency(0, 'CLP'), '$0');
});
