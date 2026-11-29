import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import type { ToastMessage } from '../types/finance';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed z-50 bottom-[72px] right-4 left-4 sm:left-auto sm:bottom-6 sm:right-6 flex flex-col gap-2 pointer-events-none"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'warning'
              ? AlertCircle
              : Info;
        const iconColor =
          toast.tone === 'success'
            ? 'var(--status-positive)'
            : toast.tone === 'warning'
              ? 'var(--status-warning)'
              : 'var(--accent-text)';

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto animate-sheet-in px-4 py-3 flex items-center justify-between gap-3 sm:min-w-[280px] sm:max-w-sm theme-control"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)',
              boxShadow: 'var(--shadow-modal)',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon className="w-4 h-4 shrink-0" style={{ color: iconColor }} aria-hidden="true" />
              <p className="text-xs sm:text-sm font-medium text-[var(--text-primary)] leading-snug">
                {toast.text}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              aria-label="Cerrar notificación"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
