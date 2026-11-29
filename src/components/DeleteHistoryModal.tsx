import { useEffect } from 'react';
import { AlertTriangle, RotateCcw, Trash2, X } from 'lucide-react';
import type { CurrencyCode, PaymentRecord } from '../types/finance';
import { formatCurrency, formatShortDate, getPartnerLabel } from '../utils/finance';

interface DeleteHistoryModalProps {
  payment: PaymentRecord | null;
  currency: CurrencyCode;
  onClose: () => void;
  onConfirm: (paymentId: string, revertDebt: boolean) => void;
}

export function DeleteHistoryModal({
  payment,
  currency,
  onClose,
  onConfirm,
}: DeleteHistoryModalProps) {
  useEffect(() => {
    if (!payment) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [payment, onClose]);

  if (!payment) return null;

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
        aria-labelledby="delete-history-title"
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

        <div className="p-6 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className="w-10 h-10 theme-control flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--status-danger-soft)',
                  color: 'var(--status-danger)',
                }}
                aria-hidden="true"
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="delete-history-title"
                  className="font-display text-lg font-semibold text-[var(--text-primary)]"
                >
                  Eliminar registro del historial
                </h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Elige cómo deseas manejar el saldo del gasto asociado.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="theme-btn min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer shrink-0"
              aria-label="Cancelar eliminación"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            className="p-4 theme-control flex flex-col gap-1"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <p className="text-sm font-semibold text-[var(--text-primary)]">{payment.expenseTitle}</p>
            <p className="text-xs text-[var(--text-secondary)] font-mono-tabular">
              {formatCurrency(payment.amount, currency)} · Pagó {getPartnerLabel(payment.paidBy)} ·{' '}
              {formatShortDate(payment.date)}
              {payment.installmentNumber && payment.installmentTotal
                ? ` · Cuota ${payment.installmentNumber} de ${payment.installmentTotal}`
                : ''}
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => {
                onConfirm(payment.id, true);
                onClose();
              }}
              className="theme-btn w-full min-h-[48px] px-4 py-3 text-left flex items-start gap-3 cursor-pointer"
              style={{
                backgroundColor: 'var(--status-danger)',
                color: '#ffffff',
              }}
            >
              <RotateCcw className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <span className="block text-sm font-semibold">
                  Eliminar y revertir saldo de la deuda
                </span>
                <span className="block text-xs opacity-90 mt-0.5">
                  El monto volverá a sumarse a la deuda pendiente y actualizará el total pagado.
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onConfirm(payment.id, false);
                onClose();
              }}
              className="theme-btn w-full min-h-[48px] px-4 py-3 text-left flex items-start gap-3 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <Trash2 className="w-4 h-4 mt-0.5 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
              <div>
                <span className="block text-sm font-semibold">
                  Solo borrar el registro visual
                </span>
                <span className="block text-xs text-[var(--text-muted)] mt-0.5">
                  Quita esta fila del historial sin alterar la deuda pendiente ni el total pagado.
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="theme-btn w-full min-h-[42px] text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer mt-1"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
