import { useEffect, useState, type FormEvent } from 'react';
import { CalendarClock, X } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  type CurrencyCode,
  type ExpenseCategory,
  type Partner,
  type SplitMode,
} from '../types/finance';
import {
  type CreateExpenseInput,
  formatCurrency,
  getInstallmentAmount,
  getTodayISO,
} from '../utils/finance';

interface ExpenseModalProps {
  isOpen: boolean;
  currency: CurrencyCode;
  defaultPayer: Partner;
  onClose: () => void;
  onSubmit: (input: CreateExpenseInput) => void;
}

const QUICK_INSTALLMENTS = [3, 6, 12];

export function ExpenseModal({
  isOpen,
  currency,
  defaultPayer,
  onClose,
  onSubmit,
}: ExpenseModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Hogar');
  const [amountRaw, setAmountRaw] = useState('');
  const [paidBy, setPaidBy] = useState<Partner>(defaultPayer);
  const [splitMode, setSplitMode] = useState<SplitMode>('50/50');
  const [customElRaw, setCustomElRaw] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [isInstallment, setIsInstallment] = useState(false);
  const [installmentCountRaw, setInstallmentCountRaw] = useState('6');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTitle('');
      setCategory('Hogar');
      setAmountRaw('');
      setPaidBy(defaultPayer);
      setSplitMode('50/50');
      setCustomElRaw('');
      setDate(getTodayISO());
      setIsInstallment(false);
      setInstallmentCountRaw('6');
      setError(null);
    }
  }, [isOpen, defaultPayer]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const numericTotal = Number(amountRaw.replace(',', '.'));
  const validTotal = Number.isFinite(numericTotal) && numericTotal > 0 ? numericTotal : 0;
  const installmentCount = Math.max(2, Math.min(60, Math.floor(Number(installmentCountRaw) || 2)));
  const perInstallment = validTotal > 0 ? getInstallmentAmount(validTotal, installmentCount) : 0;

  const customElNumeric = Number(customElRaw.replace(',', '.'));
  const validCustomEl = Number.isFinite(customElNumeric) && customElNumeric >= 0 ? customElNumeric : 0;
  const computedEllaCustom = Math.max(0, Math.round((validTotal - validCustomEl) * 100) / 100);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Ingresa un concepto o título para el gasto.');
      return;
    }
    if (!Number.isFinite(numericTotal) || numericTotal <= 0) {
      setError('Ingresa un monto total mayor a cero.');
      return;
    }
    if (splitMode === 'custom') {
      if (!Number.isFinite(customElNumeric) || customElNumeric < 0 || customElNumeric > numericTotal) {
        setError('El monto asignado a Él debe estar entre 0 y el monto total.');
        return;
      }
    }
    if (isInstallment) {
      const parsedCount = Math.floor(Number(installmentCountRaw));
      if (!Number.isFinite(parsedCount) || parsedCount < 2 || parsedCount > 60) {
        setError('Define un número de cuotas entre 2 y 60.');
        return;
      }
    }

    onSubmit({
      title: cleanTitle,
      category,
      totalAmount: numericTotal,
      paidBy,
      splitMode,
      customElShare: splitMode === 'custom' ? customElNumeric : undefined,
      date: date || getTodayISO(),
      isInstallment,
      installmentCount: isInstallment ? installmentCount : 1,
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
        aria-labelledby="expense-modal-title"
        className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto animate-sheet-in rounded-t-3xl sm:rounded-[var(--radius-card)]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-modal)',
        }}
      >
        {/* Indicador táctil móvil */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center" aria-hidden="true">
          <div className="w-10 h-1.5 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
        </div>

        <div
          className="px-6 py-4 flex items-center justify-between gap-4"
          style={{ borderBottom: '1px solid var(--border-hairline)' }}
        >
          <div>
            <h2
              id="expense-modal-title"
              className="font-display text-lg font-semibold text-[var(--text-primary)]"
            >
              Nuevo gasto compartido
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Define quién pagó, cómo se divide y si es en cuotas.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="theme-btn min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            aria-label="Cerrar formulario de nuevo gasto"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-5" noValidate>
          {error && (
            <div
              role="alert"
              className="p-3.5 text-xs font-medium theme-control"
              style={{
                backgroundColor: 'var(--status-danger-soft)',
                color: 'var(--status-danger)',
              }}
            >
              {error}
            </div>
          )}

          {/* Título / Concepto */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="expense-title" className="text-xs font-semibold text-[var(--text-secondary)]">
              Título o concepto
            </label>
            <input
              id="expense-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ej. Arriendo, Supermercado, Boletos de avión"
              className="w-full min-h-[44px] px-3.5 text-sm theme-control text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-strong)',
              }}
              required
            />
          </div>

          {/* Categoría + Fecha */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="expense-category" className="text-xs font-semibold text-[var(--text-secondary)]">
                Categoría
              </label>
              <select
                id="expense-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full min-h-[44px] px-3.5 text-sm theme-control text-[var(--text-primary)]"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="expense-date" className="text-xs font-semibold text-[var(--text-secondary)]">
                Fecha
              </label>
              <input
                id="expense-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm theme-control text-[var(--text-primary)] font-mono-tabular"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-strong)',
                }}
                required
              />
            </div>
          </div>

          {/* Monto Total + Quién pagó inicialmente */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="expense-amount" className="text-xs font-semibold text-[var(--text-secondary)]">
                Monto total ({currency})
              </label>
              <input
                id="expense-amount"
                type="number"
                min="1"
                step="any"
                inputMode="decimal"
                value={amountRaw}
                onChange={(e) => {
                  setAmountRaw(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="150000"
                className="w-full min-h-[44px] px-3.5 text-sm theme-control text-[var(--text-primary)] font-mono-tabular placeholder:text-[var(--text-muted)]"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-strong)',
                }}
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Quién pagó inicialmente
              </span>
              <div
                className="grid grid-cols-2 gap-1 p-1 theme-control"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
                role="radiogroup"
                aria-label="Quién pagó inicialmente"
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
                      className="theme-btn min-h-[36px] text-xs font-semibold cursor-pointer whitespace-nowrap"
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
          </div>

          {/* División 50/50 o personalizada */}
          <div className="flex flex-col gap-2.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              División del gasto
            </span>
            <div
              className="grid grid-cols-2 gap-1 p-1 theme-control"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setSplitMode('50/50')}
                className="theme-btn min-h-[38px] text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: splitMode === '50/50' ? 'var(--bg-surface)' : 'transparent',
                  color: splitMode === '50/50' ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: splitMode === '50/50' ? 'var(--shadow-card)' : 'none',
                }}
              >
                50 / 50 (Partes iguales)
              </button>
              <button
                type="button"
                onClick={() => {
                  setSplitMode('custom');
                  if (!customElRaw && validTotal > 0) {
                    setCustomElRaw(String(Math.round(validTotal / 2)));
                  }
                }}
                className="theme-btn min-h-[38px] text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: splitMode === 'custom' ? 'var(--bg-surface)' : 'transparent',
                  color: splitMode === 'custom' ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: splitMode === 'custom' ? 'var(--shadow-card)' : 'none',
                }}
              >
                Monto personalizado
              </button>
            </div>

            {splitMode === '50/50' && validTotal > 0 && (
              <p className="text-xs text-[var(--text-muted)] font-mono-tabular">
                Él: {formatCurrency(validTotal / 2, currency)} · Ella:{' '}
                {formatCurrency(validTotal / 2, currency)}
              </p>
            )}

            {splitMode === 'custom' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="flex flex-col gap-1">
                  <label htmlFor="custom-el-share" className="text-xs text-[var(--text-muted)]">
                    Parte de Él
                  </label>
                  <input
                    id="custom-el-share"
                    type="number"
                    min="0"
                    max={validTotal || undefined}
                    step="any"
                    value={customElRaw}
                    onChange={(e) => setCustomElRaw(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[42px] px-3 text-sm theme-control font-mono-tabular text-[var(--text-primary)]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-strong)',
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-[var(--text-muted)]">Parte de Ella (auto)</span>
                  <div
                    className="w-full min-h-[42px] px-3 flex items-center text-sm theme-control font-mono-tabular text-[var(--text-secondary)]"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    {formatCurrency(computedEllaCustom, currency)}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Toggle Pago en Cuotas */}
          <div
            className="p-4 theme-control flex flex-col gap-3.5"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <CalendarClock className="w-4 h-4 text-[var(--accent-text)]" aria-hidden="true" />
                <div>
                  <label
                    htmlFor="installment-toggle"
                    className="text-sm font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    Pago en cuotas
                  </label>
                  <p className="text-xs text-[var(--text-muted)]">
                    Divide el total en cuotas mensuales con seguimiento visual.
                  </p>
                </div>
              </div>

              <button
                id="installment-toggle"
                type="button"
                role="switch"
                aria-checked={isInstallment}
                onClick={() => setIsInstallment((prev) => !prev)}
                className="relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer"
                style={{
                  backgroundColor: isInstallment ? 'var(--accent)' : 'var(--border-strong)',
                }}
              >
                <span
                  className="block w-5 h-5 rounded-full bg-white shadow-sm transition-transform"
                  style={{
                    transform: isInstallment ? 'translateX(24px)' : 'translateX(4px)',
                  }}
                />
              </button>
            </div>

            {isInstallment && (
              <div className="flex flex-col gap-3 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {QUICK_INSTALLMENTS.map((preset) => {
                      const selected = Number(installmentCountRaw) === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setInstallmentCountRaw(String(preset))}
                          className="theme-btn min-h-[36px] px-3 text-xs font-semibold font-mono-tabular cursor-pointer"
                          style={{
                            backgroundColor: selected ? 'var(--accent)' : 'var(--bg-surface)',
                            color: selected ? 'var(--accent-contrast)' : 'var(--text-primary)',
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          {preset} cuotas
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="installment-count-input"
                      className="text-xs text-[var(--text-secondary)]"
                    >
                      Otra:
                    </label>
                    <input
                      id="installment-count-input"
                      type="number"
                      min="2"
                      max="60"
                      value={installmentCountRaw}
                      onChange={(e) => setInstallmentCountRaw(e.target.value)}
                      className="w-20 min-h-[36px] px-2.5 text-sm font-mono-tabular theme-control text-[var(--text-primary)]"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-strong)',
                      }}
                    />
                  </div>
                </div>

                <div
                  className="px-3.5 py-2.5 theme-control flex items-center justify-between text-xs"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <span className="text-[var(--text-secondary)]">Valor estimado por cuota</span>
                  <strong className="font-mono-tabular text-sm font-semibold text-[var(--accent-text)]">
                    {validTotal > 0 ? formatCurrency(perInstallment, currency) : '—'}
                  </strong>
                </div>
              </div>
            )}
          </div>

          {/* Botones de cierre y envío */}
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
              Guardar gasto
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
