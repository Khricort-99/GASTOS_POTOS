import { useState } from 'react';
import { CheckCircle2, History, Receipt, Trash2 } from 'lucide-react';
import type {
  CurrencyCode,
  Expense,
  HistoryFilter,
  PaymentRecord,
} from '../types/finance';
import {
  formatCurrency,
  formatShortDate,
  getPartnerLabel,
  isExpenseSettled,
} from '../utils/finance';
import { EmptyState } from './EmptyState';

interface HistoryViewProps {
  expenses: Expense[];
  payments: PaymentRecord[];
  currency: CurrencyCode;
  onRequestDeletePayment: (payment: PaymentRecord) => void;
  onOpenNewExpense: () => void;
}

const FILTER_OPTIONS: { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'el', label: 'Pagos de Él' },
  { id: 'ella', label: 'Pagos de Ella' },
  { id: 'settled', label: 'Gastos liquidados' },
];

export function HistoryView({
  expenses,
  payments,
  currency,
  onRequestDeletePayment,
  onOpenNewExpense,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const settledExpenses = expenses.filter((e) => isExpenseSettled(e));

  const filteredPayments = payments.filter((pmt) => {
    if (filter === 'el') return pmt.paidBy === 'el';
    if (filter === 'ella') return pmt.paidBy === 'ella';
    return true;
  });

  const totalFilteredAmount =
    filter === 'settled'
      ? settledExpenses.reduce((acc, e) => acc + e.totalAmount, 0)
      : filteredPayments.reduce((acc, p) => acc + p.amount, 0);

  return (
    <section className="flex flex-col gap-5" aria-label="Historial de pagos y movimientos">
      {/* Barra de filtros segmentados */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 theme-control self-start"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
          role="tablist"
          aria-label="Filtrar historial"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(opt.id)}
                className="theme-btn min-h-[38px] px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--bg-segment-active)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: active ? 'var(--shadow-card)' : 'none',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[var(--text-muted)] font-mono-tabular">
          {filter === 'settled'
            ? `${settledExpenses.length} ${settledExpenses.length === 1 ? 'gasto liquidado' : 'gastos liquidados'} · ${formatCurrency(totalFilteredAmount, currency)}`
            : `${filteredPayments.length} ${filteredPayments.length === 1 ? 'movimiento' : 'movimientos'} · ${formatCurrency(totalFilteredAmount, currency)}`}
        </p>
      </div>

      {/* Vista: Gastos Liquidados */}
      {filter === 'settled' ? (
        settledExpenses.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="w-7 h-7" />}
            title="Aún no hay gastos liquidados"
            description="Cuando completes el 100% de las cuotas o abonos de un gasto compartido, aparecerá aquí como registro cerrado."
          />
        ) : (
          <div className="theme-surface overflow-hidden">
            <ul className="divide-y divide-[var(--border-hairline)]">
              {settledExpenses.map((exp) => (
                <li
                  key={exp.id}
                  className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className="w-9 h-9 theme-control flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--status-positive-soft)',
                        color: 'var(--status-positive)',
                      }}
                      aria-hidden="true"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {exp.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-x-1.5">
                        <span>{exp.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Pagó {getPartnerLabel(exp.paidBy)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {exp.isInstallment
                            ? `${exp.installmentCount} cuotas cubiertas`
                            : 'Pago único'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatShortDate(exp.date)}</span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className="font-mono-tabular text-sm font-semibold"
                      style={{ color: 'var(--status-positive)' }}
                    >
                      {formatCurrency(exp.totalAmount, currency)}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">Liquidado</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )
      ) : filteredPayments.length === 0 ? (
        <EmptyState
          icon={<History className="w-7 h-7" />}
          title="Sin movimientos en este filtro"
          description={
            payments.length === 0
              ? 'Cada abono o pago de cuota que registres aparecerá automáticamente aquí con fecha, monto y detalle.'
              : 'No se encontraron pagos registrados para el filtro seleccionado.'
          }
          actionLabel={payments.length === 0 ? 'Registrar nuevo gasto' : undefined}
          onAction={payments.length === 0 ? onOpenNewExpense : undefined}
        />
      ) : (
        <div className="theme-surface overflow-hidden">
          <ul className="divide-y divide-[var(--border-hairline)]" data-testid="history-payment-list">
            {filteredPayments.map((pmt) => (
              <li
                key={pmt.id}
                className="px-5 py-4 flex items-center justify-between gap-3 sm:gap-4 hover:bg-[var(--bg-hover)] transition-colors"
                data-testid={`history-row-${pmt.id}`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <span
                    className="w-9 h-9 theme-control flex items-center justify-center shrink-0 mt-0.5"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                    aria-hidden="true"
                  >
                    <Receipt className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {pmt.expenseTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>{formatShortDate(pmt.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Abonó {getPartnerLabel(pmt.paidBy)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {pmt.installmentNumber && pmt.installmentTotal
                          ? `Cuota ${pmt.installmentNumber} de ${pmt.installmentTotal}`
                          : 'Abono libre'}
                      </span>
                      {pmt.note && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[200px]">{pmt.note}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  <div className="text-right">
                    <p
                      className="font-mono-tabular text-sm sm:text-base font-semibold"
                      style={{ color: 'var(--status-positive)' }}
                    >
                      +{formatCurrency(pmt.amount, currency)}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">{pmt.category}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRequestDeletePayment(pmt)}
                    className="theme-btn min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)] cursor-pointer"
                    aria-label={`Eliminar pago de ${pmt.expenseTitle} del ${formatShortDate(pmt.date)}`}
                    title="Eliminar registro"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
