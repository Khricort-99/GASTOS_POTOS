import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Ocurrió un problema inesperado al sincronizar los datos.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed.error?.toLowerCase().includes('quota exceeded')) {
        friendly =
          'Se alcanzó el límite diario gratuito de Firestore. La cuota se restablecerá mañana.';
      } else if (parsed.error?.toLowerCase().includes('permission')) {
        friendly =
          'No tienes permisos para completar esta operación en Firestore. Verifica tu sesión e inténtalo de nuevo.';
      }
    } catch {
      // Mensaje estándar
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
          <div className="theme-surface max-w-md w-full p-6 flex flex-col items-center text-center gap-4">
            <div
              className="w-12 h-12 theme-control flex items-center justify-center"
              style={{
                backgroundColor: 'var(--status-danger-soft)',
                color: 'var(--status-danger)',
              }}
              aria-hidden="true"
            >
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Error de sincronización
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)] leading-relaxed">
                {this.state.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="theme-btn min-h-[44px] px-5 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Recargar aplicación</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
