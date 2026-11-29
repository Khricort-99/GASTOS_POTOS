import { useState, type FormEvent } from 'react';
import {
  Check,
  Cloud,
  CloudUpload,
  Copy,
  Link2,
  LogIn,
  LogOut,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CloudHousehold, CloudMember } from '../firebase/firestoreService';
import { normalizeInviteCode } from '../firebase/validation';

interface CloudSyncPanelProps {
  authReady: boolean;
  cloudUser: User | null;
  household: CloudHousehold | null;
  members: CloudMember[];
  isSyncing: boolean;
  localBackupCount: number;
  cloudExpenseCount: number;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onJoinByCode: (code: string) => Promise<void>;
  onUploadLocalToCloud: () => Promise<void>;
}

export function CloudSyncPanel({
  authReady,
  cloudUser,
  household,
  members,
  isSyncing,
  localBackupCount,
  cloudExpenseCount,
  onSignIn,
  onSignOut,
  onJoinByCode,
  onUploadLocalToCloud,
}: CloudSyncPanelProps) {
  const [inviteInput, setInviteInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [joining, setJoining] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [uploading, setUploading] = useState(false);

  const handleCopyCode = async () => {
    if (!household?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(household.inviteCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback sin portapapeles
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeInviteCode(inviteInput);
    if (clean.length !== 8) return;
    setJoining(true);
    try {
      await onJoinByCode(clean);
      setInviteInput('');
    } finally {
      setJoining(false);
    }
  };

  const handleUploadLocal = async () => {
    setUploading(true);
    try {
      await onUploadLocalToCloud();
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="theme-surface p-6 flex flex-col gap-5 lg:col-span-2" data-testid="cloud-sync-panel">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div
            className="w-10 h-10 theme-control flex items-center justify-center shrink-0"
            style={{
              backgroundColor: cloudUser ? 'var(--status-positive-soft)' : 'var(--accent-soft)',
              color: cloudUser ? 'var(--status-positive)' : 'var(--accent-text)',
            }}
            aria-hidden="true"
          >
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Sincronización en tiempo real con Firestore
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed max-w-2xl">
              {cloudUser
                ? 'Tus gastos, cuotas, pagos y preferencias se sincronizan automáticamente en Firebase Firestore entre ambos dispositivos.'
                : 'Conecta tu cuenta de Google para respaldar tus datos en Firebase Firestore y compartir el mismo espacio financiero en tiempo real con tu pareja.'}
            </p>
          </div>
        </div>

        {!cloudUser ? (
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={!authReady || signingIn}
            className="theme-btn min-h-[44px] px-5 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
            }}
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>{signingIn ? 'Conectando...' : 'Conectar con Google'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="theme-btn min-h-[42px] px-4 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cerrar sesión</span>
          </button>
        )}
      </div>

      {cloudUser && household && (
        <div
          className="pt-5 grid grid-cols-1 md:grid-cols-2 gap-5"
          style={{ borderTop: '1px solid var(--border-hairline)' }}
        >
          {/* Columna izquierda: Cuenta activa + Código de pareja */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Cuenta conectada
              </span>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {cloudUser.displayName || 'Usuario Google'}
                {cloudUser.email ? (
                  <span className="text-xs text-[var(--text-muted)]"> · {cloudUser.email}</span>
                ) : null}
              </p>
              <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 mt-0.5">
                <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {members.length > 0
                    ? `Integrantes (${members.length}): ${members.map((m) => m.displayName).join(' · ')}`
                    : isSyncing
                      ? 'Cargando espacio compartido...'
                      : 'Espacio personal listo para compartir'}
                </span>
              </p>
            </div>

            <div
              className="p-4 theme-control flex items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="min-w-0">
                <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                  Código para invitar a tu pareja
                </span>
                <span className="font-mono-tabular text-base font-semibold tracking-wider text-[var(--text-primary)]">
                  {household.inviteCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="theme-btn min-h-[38px] px-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Columna derecha: Unirse al espacio de pareja + Migrar locales */}
          <div className="flex flex-col justify-between gap-4">
            <form onSubmit={handleJoinSubmit} className="flex flex-col gap-2">
              <label
                htmlFor="partner-invite-code"
                className="text-xs font-semibold text-[var(--text-secondary)]"
              >
                Unirse al espacio de tu pareja
              </label>
              <p className="text-xs text-[var(--text-muted)]">
                Ingresa el código de 8 caracteres que te compartió tu pareja para sincronizar los mismos gastos.
              </p>
              <div className="flex items-center gap-2 mt-1">
                <input
                  id="partner-invite-code"
                  type="text"
                  maxLength={8}
                  value={inviteInput}
                  onChange={(e) => setInviteInput(normalizeInviteCode(e.target.value))}
                  placeholder="Ej. DUO7K4M2"
                  className="flex-1 min-h-[42px] px-3.5 text-sm font-mono-tabular uppercase tracking-wider theme-control text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-strong)',
                  }}
                />
                <button
                  type="submit"
                  disabled={inviteInput.length !== 8 || joining}
                  className="theme-btn min-h-[42px] px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{joining ? 'Uniendo...' : 'Unirse'}</span>
                </button>
              </div>
            </form>

            {cloudExpenseCount === 0 && localBackupCount > 0 && (
              <div
                className="p-3.5 theme-control flex items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  Tienes {localBackupCount}{' '}
                  {localBackupCount === 1 ? 'gasto guardado' : 'gastos guardados'} en este navegador.
                </span>
                <button
                  type="button"
                  onClick={() => void handleUploadLocal()}
                  disabled={uploading}
                  className="theme-btn min-h-[36px] px-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{uploading ? 'Subiendo...' : 'Subir a la nube'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
