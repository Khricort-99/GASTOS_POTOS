import {
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Home,
  Plane,
  PlusCircle,
  Receipt,
  ShoppingCart,
  Trash2,
  Utensils,
  Zap,
} from 'lucide-react';
import type { CurrencyCode, Expense, ExpenseCategory } from '../types/finance';
import {
  formatCurrency,
  formatShortDate,
  getExpensePaidAmount,
  getExpensePendingAmount,
  getInstallmentAmount,
  getNextInstallmentPaymentAmount,
  getPaidInstallmentsCount,
  getPartnerLabel,
  isExpenseSettled,
} from '../utils/finance';

interface ExpenseCardProps {
  expense: Expense;
  currency: CurrencyCode;
  onPayNextInstallment: (expense: Expense) => void;
  onOpenPaymentModal: (expense: Expense) => void;
  onRequestDeleteExpense: (expense: Expense) => void;
}

function getCategoryIcon(category: ExpenseCategory) {
  switch (category) {
    case 'Hogar':
      return Home;
    case 'Supermercado':
      return ShoppingCart;
    case 'Salidas':
      return Utensils;
    case 'Viajes':
      return Plane;
    case 'Servicios':
      return Zap;
    default:
      return Receipt;
  }
}

export function ExpenseCard({
  expense,
  currency,
  onPayNextInstallment,
  onOpenPaymentModal,
  onRequestDeleteExpense,
}: ExpenseCardProps) {
  const Icon = getCategoryIcon(expense.category);
  const paidAmount = getExpensePaidAmount(expense);
  const pendingAmount = getExpensePendingAmount(expense);
  const settled = isExpenseSettled(expense);
  const progressPct =
    expense.totalAmount > 0 ? Math.min(100, Math.round((paidAmount / expense.totalAmount) * 100)) : 100;

  const paidInstallments = getPaidInstallmentsCount(expense);
  const perInstallment = getInstallmentAmount(expense.totalAmount, expense.installmentCount);
  const nextInstallmentAmount = getNextInstallmentPaymentAmount(expense);

  const elPct =
    expense.totalAmount > 0 ? Math.round((expense.elShareAmount / expense.totalAmount) * 100) : 50;
  const ellaPct = 100 - elPct;

  return (
    <article
      className="theme-surface p-5 flex flex-col gap-4"
      data-testid={`expense-card-${expense.id}`}
    >
      {/* Cabecera del gasto */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className="w-10 h-10 flex items-center justify-center theme-control shrink-0 mt-0.5"
            style={{
              backgroundColor: settled ? 'var(--status-positive-soft)' : 'var(--bg-subtle)',
              color: settled ? 'var(--status-positive)' : 'var(--text-secondary)',
            }}
            aria-hidden="true"
          >
            {settled ? <CheckCircle2 className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
          </div>

          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[var(--text-primary)] leading-snug truncate">
              {expense.title}
            </h3>
            {/* Metadatos limpios sin pills */}
            <p className="mt-1 text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>{expense.category}</span>
              <span aria-hidden="true">·</span>
              <span>Pagó {getPartnerLabel(expense.paidBy)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {expense.splitMode === '50/50'
                  ? 'División 50/50'
                  : `Él ${elPct}% / Ella ${ellaPct}%`}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatShortDate(expense.date)}</span>
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <p className="font-mono-tabular text-base sm:text-lg font-semibold text-[var(--text-primary)] leading-none">
            {settled ? formatCurrency(0, currency) : formatCurrency(pendingAmount, currency)}
          </p>
          <p className="mt-1 text-xs font-mono-tabular text-[var(--text-muted)]">
            {settled
              ? `Liquidado · ${formatCurrency(expense.totalAmount, currency)}`
              : `de ${formatCurrency(expense.totalAmount, currency)}`}
          </p>
        </div>
      </div>

      {/* Progreso de cuotas o cobertura */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
            {expense.isInstallment ? (
              <>
                <CalendarClock className="w-3.5 h-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                <span>
                  Cuota {paidInstallments} de {expense.installmentCount} pagadas
                </span>
                <span className="text-[var(--text-muted)] font-mono-tabular">
                  ({formatCurrency(perInstallment, currency)} c/u)
                </span>
              </>
            ) : (
              <span>
                {settled
                  ? 'Gasto cubierto en su totalidad'
                  : `Abonado ${formatCurrency(paidAmount, currency)}`}
              </span>
            )}
          </span>
          <span className="font-mono-tabular font-medium text-[var(--text-muted)] shrink-0">
            {progressPct}%
          </span>
        </div>

        <div
          className="h-2 w-full overflow-hidden"
          style={{ backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-bar)' }}
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Progreso de pago de ${expense.title}`}
        >
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${progressPct}%`,
              backgroundColor: settled ? 'var(--status-positive)' : 'var(--accent)',
              borderRadius: 'var(--radius-bar)',
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] pt-0.5">
          <span>
            Corresponde: Él{' '}
            <strong className="font-mono-tabular font-medium text-[var(--text-secondary)]">
              {formatCurrency(expense.elShareAmount, currency)}
            </strong>{' '}
            · Ella{' '}
            <strong className="font-mono-tabular font-medium text-[var(--text-secondary)]">
              {formatCurrency(expense.ellaShareAmount, currency)}
            </strong>
          </span>
          {paidAmount > 0 && (
            <span className="font-mono-tabular">
              Abonos: Él {formatCurrency(expense.elPaidAmount, currency)} · Ella{' '}
              {formatCurrency(expense.ellaPaidAmount, currency)}
            </span>
          )}
        </div>
      </div>

      {/* Barra de acciones rápidas */}
      <div
        className="pt-3.5 flex flex-wrap items-center justify-between gap-2"
        style={{ borderTop: '1px solid var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          {!settled && expense.isInstallment && (
            <button
              type="button"
              onClick={() => onPayNextInstallment(expense)}
              className="theme-btn min-h-[40px] px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
              aria-label={`Pagar cuota siguiente de ${expense.title}`}
            >
              <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Pagar cuota ({formatCurrency(nextInstallmentAmount, currency)})
              </span>
            </button>
          )}

          {!settled && (
            <button
              type="button"
              onClick={() => onOpenPaymentModal(expense)}
              className="theme-btn min-h-[40px] px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: expense.isInstallment ? 'var(--bg-subtle)' : 'var(--accent)',
                color: expense.isInstallment ? 'var(--text-primary)' : 'var(--accent-contrast)',
              }}
              aria-label={`Registrar abono para ${expense.title}`}
            >
              <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Registrar abono</span>
            </button>
          )}

          {settled && (
            <span
              className="text-xs font-medium inline-flex items-center gap-1.5"
              style={{ color: 'var(--status-positive)' }}
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Liquidado por completo</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onRequestDeleteExpense(expense)}
          className="theme-btn min-h-[40px] min-w-[40px] px-2.5 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)] cursor-pointer"
          aria-label={`Eliminar gasto ${expense.title}`}
          title="Eliminar gasto"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
