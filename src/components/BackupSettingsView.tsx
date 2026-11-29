import { useRef, type ChangeEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Download,
  Eraser,
  Moon,
  RotateCcw,
  Sun,
  Upload,
} from 'lucide-react';
import {
  CURRENCY_CONFIG,
  type CurrencyCode,
  type LightingMode,
  type UserPreferences,
  type VisualProfile,
} from '../types/finance';
import type { CloudHousehold, CloudMember } from '../firebase/firestoreService';
import { CloudSyncPanel } from './CloudSyncPanel';

interface BackupSettingsViewProps {
  preferences: UserPreferences;
  expenseCount: number;
  paymentCount: number;
  hasSampleData: boolean;
  authReady: boolean;
  cloudUser: User | null;
  household: CloudHousehold | null;
  members: CloudMember[];
  isSyncing: boolean;
  localBackupCount: number;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onJoinByCode: (code: string) => Promise<void>;
  onUploadLocalToCloud: () => Promise<void>;
  onChangeProfile: (profile: VisualProfile) => void;
  onChangeMode: (mode: LightingMode) => void;
  onChangeCurrency: (currency: CurrencyCode) => void;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => void;
  onRequestClearData: () => void;
  onRestoreSampleData: () => void;
}

export function BackupSettingsView({
  preferences,
  expenseCount,
  paymentCount,
  hasSampleData,
  authReady,
  cloudUser,
  household,
  members,
  isSyncing,
  localBackupCount,
  onSignIn,
  onSignOut,
  onJoinByCode,
  onUploadLocalToCloud,
  onChangeProfile,
  onChangeMode,
  onChangeCurrency,
  onExportJson,
  onImportJson,
  onRequestClearData,
  onRestoreSampleData,
}: BackupSettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-5" aria-label="Preferencias y respaldo de datos">
      {/* Panel 0: Sincronización en tiempo real con Firebase Firestore */}
      <CloudSyncPanel
        authReady={authReady}
        cloudUser={cloudUser}
        household={household}
        members={members}
        isSyncing={isSyncing}
        localBackupCount={localBackupCount}
        cloudExpenseCount={expenseCount}
        onSignIn={onSignIn}
        onSignOut={onSignOut}
        onJoinByCode={onJoinByCode}
        onUploadLocalToCloud={onUploadLocalToCloud}
      />
      {/* Panel 1: Apariencia y Moneda */}
      <div className="theme-surface p-6 flex flex-col gap-6">
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Apariencia y formato
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Personaliza el perfil visual, la iluminación y el formato de moneda local.
          </p>
        </div>

        {/* Selector de Perfil Visual */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            Perfil visual
          </span>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onChangeProfile('ella')}
              aria-pressed={preferences.profile === 'ella'}
              className="theme-btn p-4 text-left flex flex-col gap-1 cursor-pointer"
              style={{
                backgroundColor:
                  preferences.profile === 'ella' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                border:
                  preferences.profile === 'ella'
                    ? '1.5px solid var(--accent)'
                    : '1px solid var(--border-hairline)',
              }}
            >
              <span className="text-sm font-semibold text-[var(--text-primary)]">Perfil Ella</span>
              <span className="text-xs text-[var(--text-muted)]">
                Editorial cálido, rosa empolvado y formas suaves
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChangeProfile('el')}
              aria-pressed={preferences.profile === 'el'}
              className="theme-btn p-4 text-left flex flex-col gap-1 cursor-pointer"
              style={{
                backgroundColor:
                  preferences.profile === 'el' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                border:
                  preferences.profile === 'el'
                    ? '1.5px solid var(--accent)'
                    : '1px solid var(--border-hairline)',
              }}
            >
              <span className="text-sm font-semibold text-[var(--text-primary)]">Perfil Él</span>
              <span className="text-xs text-[var(--text-muted)]">
                Banca privada, pizarra sobria y geometría definida
              </span>
            </button>
          </div>
        </div>

        {/* Selector de Iluminación */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            Modo de iluminación
          </span>
          <div
            className="grid grid-cols-2 gap-1 p-1 theme-control"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <button
              type="button"
              onClick={() => onChangeMode('light')}
              aria-pressed={preferences.mode === 'light'}
              className="theme-btn min-h-[42px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              style={{
                backgroundColor:
                  preferences.mode === 'light' ? 'var(--bg-segment-active)' : 'transparent',
                color:
                  preferences.mode === 'light' ? 'var(--text-primary)' : 'var(--text-muted)',
                boxShadow: preferences.mode === 'light' ? 'var(--shadow-card)' : 'none',
              }}
            >
              <Sun className="w-4 h-4" aria-hidden="true" />
              <span>Modo Día</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeMode('dark')}
              aria-pressed={preferences.mode === 'dark'}
              className="theme-btn min-h-[42px] px-3 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              style={{
                backgroundColor:
                  preferences.mode === 'dark' ? 'var(--bg-segment-active)' : 'transparent',
                color:
                  preferences.mode === 'dark' ? 'var(--text-primary)' : 'var(--text-muted)',
                boxShadow: preferences.mode === 'dark' ? 'var(--shadow-card)' : 'none',
              }}
            >
              <Moon className="w-4 h-4" aria-hidden="true" />
              <span>Modo Noche</span>
            </button>
          </div>
        </div>

        {/* Selector de Moneda */}
        <div className="flex flex-col gap-2">
          <label htmlFor="currency-select" className="text-xs font-semibold text-[var(--text-secondary)]">
            Formato de moneda
          </label>
          <select
            id="currency-select"
            value={preferences.currency}
            onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
            className="w-full min-h-[44px] px-3.5 text-sm theme-control text-[var(--text-primary)]"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-strong)',
            }}
          >
            {(Object.keys(CURRENCY_CONFIG) as CurrencyCode[]).map((code) => (
              <option key={code} value={code}>
                {code} — {CURRENCY_CONFIG[code].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Panel 2: Respaldo JSON y Reinicio */}
      <div className="theme-surface p-6 flex flex-col justify-between gap-6">
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Respaldo y sincronización JSON
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed">
              {cloudUser
                ? 'Tus registros se guardan en tiempo real en Firebase Firestore. También puedes exportar o importar una copia JSON cuando lo necesites.'
                : 'Todos tus gastos, cuotas e historial se guardan automáticamente en este navegador. Exporta un archivo JSON para respaldarlos o conecta Google arriba para sincronizarlos en Firestore.'}
            </p>
          </div>

          <div
            className="p-4 theme-control flex items-center justify-between text-xs"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <span className="text-[var(--text-secondary)]">
              {cloudUser ? 'Registros en Firestore' : 'Registros locales guardados'}
            </span>
            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
              {expenseCount} gastos · {paymentCount} pagos
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onExportJson}
              className="theme-btn min-h-[46px] px-4 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Exportar JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="theme-btn min-h-[46px] px-4 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Importar JSON</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="sr-only"
              aria-label="Seleccionar archivo de respaldo JSON"
            />
          </div>
        </div>

        {/* Limpiar datos de prueba / empezar desde cero */}
        <div
          className="pt-5 flex flex-col gap-3"
          style={{ borderTop: '1px solid var(--border-hairline)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {hasSampleData ? 'Datos de prueba activos' : 'Reiniciar registros'}
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {hasSampleData
                  ? 'Elimina los ejemplos iniciales para comenzar tus registros en cero.'
                  : 'Borra todos los datos locales o vuelve a cargar los ejemplos iniciales.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onRequestClearData}
              disabled={expenseCount === 0 && paymentCount === 0}
              className="theme-btn min-h-[42px] px-4 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              style={{
                backgroundColor: 'var(--status-danger-soft)',
                color: 'var(--status-danger)',
              }}
            >
              <Eraser className="w-4 h-4" aria-hidden="true" />
              <span>
                {hasSampleData ? 'Limpiar datos de prueba' : 'Vaciar todos los datos'}
              </span>
            </button>

            {expenseCount === 0 && (
              <button
                type="button"
                onClick={onRestoreSampleData}
                className="theme-btn min-h-[42px] px-4 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Cargar datos de ejemplo</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
