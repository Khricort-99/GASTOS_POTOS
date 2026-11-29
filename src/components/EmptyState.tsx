import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="theme-surface p-10 sm:p-12 flex flex-col items-center justify-center text-center gap-4">
      <div
        className="w-14 h-14 theme-control flex items-center justify-center"
        style={{
          backgroundColor: 'var(--accent-soft)',
          color: 'var(--accent-text)',
        }}
        aria-hidden="true"
      >
        {icon}
      </div>
      <div className="max-w-sm">
        <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
          {title}
        </h3>
        <p className="mt-1.5 text-sm text-[var(--text-muted)] leading-relaxed">
          {description}
        </p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="theme-btn mt-1 min-h-[44px] px-5 text-sm font-semibold cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-contrast)',
          }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
