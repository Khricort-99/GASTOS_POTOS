import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { CurrencyCode, Expense, Partner } from '../types/finance';
import {
  formatCurrency,
  getExpensePendingAmount,
  getNextInstallmentPaymentAmount,
  getSuggestedPayer,
  getTodayISO,
} from '../utils/finance';

interface PaymentModalProps {
  expense: Expense | null;
  currency: CurrencyCode;
  onClose: () => void;
  onConfirmPayment: (payload: {
    expenseId: string;
    amount: number;
    paidBy: Partner;
    date: string;
    note?: string;
    isInstallmentPayment?: boolean;
  }) => void;
}

export function PaymentModal({
  expense,
  currency,
  onClose,
  onConfirmPayment,
}: PaymentModalProps) {
  const [amountRaw, setAmountRaw] = useState('');
  const [paidBy, setPaidBy] = useState<Partner>('el');
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (expense) {
      const suggestedAmount = expense.isInstallment
        ? getNextInstallmentPaymentAmount(expense)
        : Math.min(
            getExpensePendingAmount(expense),
            expense.paidBy === 'el' ? expense.ellaShareAmount : expense.elShareAmount
          ) || getExpensePendingAmount(expense);
      setAmountRaw(String(Math.round(suggestedAmount)));
      setPaidBy(getSuggestedPayer(expense));
      setDate(getTodayISO());
      setNote('');
      setError(null);
    }
  }, [expense]);

  useEffect(() => {
    if (!expense) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [expense, onClose]);

  if (!expense) return null;

  const pending = getExpensePendingAmount(expense);
  const nextCuota = getNextInstallmentPaymentAmount(expense);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(amountRaw.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError('Ingresa un monto de abono válido mayor a cero.');
      return;
    }
    if (numeric > pending + 0.01) {
      setError(`El abono no puede superar el saldo pendiente (${formatCurrency(pending, currency)}).`);
      return;
    }

    const isCuotaExact =
      expense.isInstallment && Math.abs(numeric - nextCuota) < 1;

    onConfirmPayment({
      expenseId: expense.id,
      amount: Math.min(pending, numeric),
      paidBy,
      date: date || getTodayISO(),
      note: note.trim() || undefined,
      isInstallmentPayment: isCuotaExact,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-backdrop-in"
      style={{ backgroundColor: 'rgba(6, 9, 14, 0.72)', backdropFilter: 'blur(4px)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-modal-title"
        className="w-full sm:max-w-md animate-sheet-in rounded-t-3xl sm:rounded-[var(--radius-card)]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-modal)',
        }}
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center" aria-hidden="true">
          <div className="w-10 h-1.5 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
        </div>

        <div
          className="px-6 py-4 flex items-center justify-between gap-4"
          style={{ borderBottom: '1px solid var(--border-hairline)' }}
        >
          <div className="min-w-0">
            <h2
              id="payment-modal-title"
              className="font-display text-lg font-semibold text-[var(--text-primary)] truncate"
            >
              Registrar abono
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
              {expense.title} · Pendiente{' '}
              <span className="font-mono-tabular font-medium text-[var(--text-secondary)]">
                {formatCurrency(pending, currency)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="theme-btn min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer shrink-0"
            aria-label="Cerrar diálogo de abono"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-5" noValidate>
          {error && (
            <div
              role="alert"
              className="p-3 text-xs font-medium theme-control"
              style={{
                backgroundColor: 'var(--status-danger-soft)',
                color: 'var(--status-danger)',
              }}
            >
              {error}
            </div>
          )}

          {/* Monto + accesos rápidos */}
          <div className="flex flex-col gap-2">
            <label htmlFor="payment-amount" className="text-xs font-semibold text-[var(--text-secondary)]">
              Monto a abonar ({currency})
            </label>
            <input
              id="payment-amount"
              type="number"
              min="1"
              max={pending}
              step="any"
              inputMode="decimal"
              value={amountRaw}
              onChange={(e) => {
                setAmountRaw(e.target.value);
                if (error) setError(null);
              }}
              className="w-full min-h-[46px] px-3.5 text-base font-semibold font-mono-tabular theme-control text-[var(--text-primary)]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-strong)',
              }}
              required
            />
            <div className="flex flex-wrap gap-2">
              {expense.isInstallment && nextCuota < pending && (
                <button
                  type="button"
                  onClick={() => setAmountRaw(String(Math.round(nextCuota)))}
                  className="theme-btn px-2.5 py-1.5 text-xs font-medium cursor-pointer font-mono-tabular"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  1 cuota ({formatCurrency(nextCuota, currency)})
                </button>
              )}
              <button
                type="button"
                onClick={() => setAmountRaw(String(Math.round(pending / 2)))}
                className="theme-btn px-2.5 py-1.5 text-xs font-medium cursor-pointer font-mono-tabular"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                50% ({formatCurrency(pending / 2, currency)})
              </button>
              <button
                type="button"
                onClick={() => setAmountRaw(String(Math.round(pending)))}
                className="theme-btn px-2.5 py-1.5 text-xs font-medium cursor-pointer font-mono-tabular"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                Saldar todo ({formatCurrency(pending, currency)})
              </button>
            </div>
          </div>

          {/* Quién realiza el abono */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Quién realiza el pago
              </span>
              <div
                className="grid grid-cols-2 gap-1 p-1 theme-control"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
                role="radiogroup"
                aria-label="Quién realiza el pago"
              >
                {(['el', 'ella'] as const).map((partner) => {
                  const active = paidBy === partner;
                  return (
                    <button
                      key={partner}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setPaidBy(partner)}
                      className="theme-btn min-h-[36px] text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                        color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                        boxShadow: active ? 'var(--shadow-card)' : 'none',
                      }}
                    >
                      {partner === 'el' ? 'Él' : 'Ella'}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="payment-date" className="text-xs font-semibold text-[var(--text-secondary)]">
                Fecha del pago
              </label>
              <input
                id="payment-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3 text-sm font-mono-tabular theme-control text-[var(--text-primary)]"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-strong)',
                }}
              />
            </div>
          </div>

          {/* Nota opcional */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="payment-note" className="text-xs font-semibold text-[var(--text-secondary)]">
              Nota opcional
            </label>
            <input
              id="payment-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej. Transferencia bancaria, efectivo"
              className="w-full min-h-[44px] px-3.5 text-sm theme-control text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-strong)',
              }}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="theme-btn min-h-[44px] px-4 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="theme-btn min-h-[44px] px-5 text-sm font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              Confirmar abono
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
