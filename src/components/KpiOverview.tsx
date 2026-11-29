import { Clock3, Wallet } from 'lucide-react';
import type { CurrencyCode, DashboardSummary } from '../types/finance';
import { formatCurrency } from '../utils/finance';

interface KpiOverviewProps {
  summary: DashboardSummary;
  currency: CurrencyCode;
}

export function KpiOverview({ summary, currency }: KpiOverviewProps) {
  const paidRatio =
    summary.totalExpenses > 0
      ? Math.min(100, Math.round((summary.totalPaid / summary.totalExpenses) * 100))
      : 0;

  return (
    <section aria-label="Indicadores financieros principales">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 lg:gap-5">
        {/* KPI 1: Deuda Total Pendiente */}
        <article className="theme-surface p-5 lg:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              Deuda total pendiente
            </span>
            <span
              className="w-9 h-9 flex items-center justify-center theme-control shrink-0"
              style={{ backgroundColor: 'var(--status-warning-soft)', color: 'var(--status-warning)' }}
              aria-hidden="true"
            >
              <Clock3 className="w-[18px] h-[18px]" />
            </span>
          </div>

          <div>
            <p
              className="font-mono-tabular text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-[var(--text-primary)] leading-none"
              data-testid="kpi-pending-debt"
            >
              {formatCurrency(summary.totalPendingDebt, currency)}
            </p>
            <p className="mt-2.5 text-xs text-[var(--text-muted)]">
              {summary.activeCount === 0
                ? 'Sin gastos pendientes por cubrir'
                : `${summary.activeCount} ${summary.activeCount === 1 ? 'gasto activo' : 'gastos activos'} · ${100 - paidRatio}% restante`}
            </p>
          </div>
        </article>

        {/* KPI 2: Total Pagado / Abonado */}
        <article className="theme-surface p-5 lg:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              Total pagado / abonado
            </span>
            <span
              className="w-9 h-9 flex items-center justify-center theme-control shrink-0"
              style={{ backgroundColor: 'var(--status-positive-soft)', color: 'var(--status-positive)' }}
              aria-hidden="true"
            >
              <Wallet className="w-[18px] h-[18px]" />
            </span>
          </div>

          <div>
            <p
              className="font-mono-tabular text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-[var(--text-primary)] leading-none"
              data-testid="kpi-total-paid"
            >
              {formatCurrency(summary.totalPaid, currency)}
            </p>
            <div className="mt-3 flex items-center gap-3">
              <div
                className="flex-1 h-1.5 overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderRadius: 'var(--radius-bar)',
                }}
              >
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${paidRatio}%`,
                    backgroundColor: 'var(--status-positive)',
                    borderRadius: 'var(--radius-bar)',
                  }}
                />
              </div>
              <span className="font-mono-tabular text-xs font-medium text-[var(--text-muted)] shrink-0">
                {paidRatio}% · {summary.settledCount}{' '}
                {summary.settledCount === 1 ? 'liquidado' : 'liquidados'}
              </span>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
