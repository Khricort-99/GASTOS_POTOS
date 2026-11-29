import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowRight,
  Cloud,
  Eraser,
  FolderSync,
  History,
  LayoutDashboard,
  Moon,
  Plus,
  Receipt,
  Search,
  Sun,
  WalletCards,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  type ActiveTab,
  type CurrencyCode,
  type Expense,
  type ExpenseCategory,
  type FinanceState,
  type LightingMode,
  type Partner,
  type PaymentRecord,
  type ToastMessage,
  type VisualProfile,
} from './types/finance';
import {
  applyPaymentToState,
  calculateDashboardSummary,
  createExpenseRecord,
  createId,
  createSampleFinanceState,
  deleteExpenseFromState,
  deletePaymentFromState,
  formatCurrency,
  formatShortDate,
  getNextInstallmentPaymentAmount,
  getPartnerLabel,
  getSuggestedPayer,
  getTodayISO,
  isExpenseSettled,
  parseBackupJson,
  type CreateExpenseInput,
} from './utils/finance';
import { loadFinanceState, saveFinanceState } from './utils/storage';
import { KpiOverview } from './components/KpiOverview';
import { ExpenseCard } from './components/ExpenseCard';
import { ExpenseModal } from './components/ExpenseModal';
import { PaymentModal } from './components/PaymentModal';
import { DeleteHistoryModal } from './components/DeleteHistoryModal';
import { ConfirmModal } from './components/ConfirmModal';
import { HistoryView } from './components/HistoryView';
import { BackupSettingsView } from './components/BackupSettingsView';
import { EmptyState } from './components/EmptyState';
import { ToastContainer } from './components/ToastContainer';
import { auth } from './firebase/config';
import {
  applyPaymentInCloud,
  clearHouseholdDataInCloud,
  createExpenseInCloud,
  deleteExpenseInCloud,
  deletePaymentInCloud,
  ensureUserAndHousehold,
  joinHouseholdByInviteCode,
  signInWithGoogle,
  signOutGoogle,
  subscribeToHouseholdData,
  updateCloudPreferences,
  uploadRecordsToCloud,
  type CloudHousehold,
  type CloudMember,
} from './firebase/firestoreService';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'resumen', label: 'Resumen', icon: LayoutDashboard },
  { id: 'gastos', label: 'Gastos', icon: WalletCards },
  { id: 'historial', label: 'Historial', icon: History },
  { id: 'respaldo', label: 'Respaldo', icon: FolderSync },
];

const TAB_TITLES: Record<ActiveTab, string> = {
  resumen: 'Resumen financiero',
  gastos: 'Gastos y cuotas',
  historial: 'Historial de movimientos',
  respaldo: 'Nube y respaldo',
};

export default function App() {
  const [state, setState] = useState<FinanceState>(() => loadFinanceState());
  const [localBackupCount, setLocalBackupCount] = useState<number>(
    () => loadFinanceState().expenses.length
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>('resumen');

  // Estado de autenticación y sincronización Firebase Firestore
  const [authReady, setAuthReady] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [household, setHousehold] = useState<CloudHousehold | null>(null);
  const [members, setMembers] = useState<CloudMember[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<Error | null>(null);

  const latestPrefsRef = useRef(state.preferences);
  latestPrefsRef.current = state.preferences;

  // Filtros en pestaña Gastos
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ExpenseCategory | 'Todas'>('Todas');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'settled'>('active');

  // Modales
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [paymentModalExpense, setPaymentModalExpense] = useState<Expense | null>(null);
  const [historyToDelete, setHistoryToDelete] = useState<PaymentRecord | null>(null);
  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);

  // Notificaciones Toast
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = createId('toast');
    setToasts([{ id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleCloudActionError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('resource-exhausted') || msg.toLowerCase().includes('quota')) {
        pushToast('Se alcanzó el límite de cuota de Firestore. Intenta más tarde.', 'warning');
        return;
      }
      if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        setCloudError(err instanceof Error ? err : new Error(msg));
        return;
      }
      pushToast(fallbackMessage, 'warning');
    },
    [pushToast]
  );

  // Aplicar atributos de tema (4 combinaciones) y clase .dark al documento
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-profile', state.preferences.profile);
    root.setAttribute('data-mode', state.preferences.mode);
    if (state.preferences.mode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.preferences.profile, state.preferences.mode]);

  // Guardar automáticamente en localStorage solo cuando está en modo local (sin sesión Google)
  useEffect(() => {
    if (!cloudUser) {
      saveFinanceState(state);
      setLocalBackupCount(state.expenses.length);
    }
  }, [state, cloudUser]);

  // Escuchar estado de Firebase Auth (Google)
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (cancelled) return;
      if (!user) {
        setCloudUser(null);
        setHousehold(null);
        setMembers([]);
        setIsSyncing(false);
        const local = loadFinanceState();
        setState(local);
        setLocalBackupCount(local.expenses.length);
        setAuthReady(true);
        return;
      }

      setCloudUser(user);
      setIsSyncing(true);
      try {
        const localBeforeAuth = loadFinanceState();
        setLocalBackupCount(localBeforeAuth.expenses.length);

        const { userProfile, household: activeHousehold } = await ensureUserAndHousehold(
          user,
          latestPrefsRef.current
        );
        if (cancelled) return;

        setHousehold(activeHousehold);
        setState({
          version: 1,
          expenses: [],
          payments: [],
          preferences: userProfile.preferences,
        });
        setAuthReady(true);
      } catch (err) {
        if (cancelled) return;
        setIsSyncing(false);
        setAuthReady(true);
        handleCloudActionError(err, 'No se pudo inicializar el espacio en Firestore.');
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [handleCloudActionError]);

  // Adjuntar listeners en tiempo real (onSnapshot) únicamente cuando Auth esté listo y exista sesión + hogar
  useEffect(() => {
    if (!authReady || !cloudUser || !household) return;

    setIsSyncing(true);
    let expensesLoaded = false;
    let paymentsLoaded = false;

    const markReadyIfDone = () => {
      if (expensesLoaded && paymentsLoaded) {
        setIsSyncing(false);
      }
    };

    const unsubscribe = subscribeToHouseholdData(household.id, {
      onExpenses: (expenses) => {
        expensesLoaded = true;
        setState((prev) => ({ ...prev, expenses }));
        markReadyIfDone();
      },
      onPayments: (payments) => {
        paymentsLoaded = true;
        setState((prev) => ({ ...prev, payments }));
        markReadyIfDone();
      },
      onMembers: (nextMembers) => {
        setMembers(nextMembers);
      },
      onError: (err) => {
        setIsSyncing(false);
        handleCloudActionError(err, 'Error al sincronizar datos con Firestore.');
      },
    });

    return () => {
      unsubscribe();
    };
  }, [authReady, cloudUser, household, handleCloudActionError]);

  if (cloudError) {
    throw cloudError;
  }

  const summary = useMemo(
    () => calculateDashboardSummary(state.expenses),
    [state.expenses]
  );

  const hasSampleData = useMemo(
    () => state.expenses.some((e) => e.isSample) || state.payments.some((p) => p.isSample),
    [state.expenses, state.payments]
  );

  const activeExpenses = useMemo(
    () => state.expenses.filter((e) => !isExpenseSettled(e)),
    [state.expenses]
  );

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.expenses.filter((exp) => {
      if (statusFilter === 'active' && isExpenseSettled(exp)) return false;
      if (statusFilter === 'settled' && !isExpenseSettled(exp)) return false;
      if (categoryFilter !== 'Todas' && exp.category !== categoryFilter) return false;
      if (q && !exp.title.toLowerCase().includes(q) && !exp.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [state.expenses, searchQuery, categoryFilter, statusFilter]);

  // Manejadores de tema y preferencias
  const handleChangeProfile = (profile: VisualProfile) => {
    if (profile === state.preferences.profile) return;
    const nextPrefs = { ...state.preferences, profile };
    setState((prev) => ({
      ...prev,
      preferences: nextPrefs,
    }));
    if (cloudUser) {
      void updateCloudPreferences(cloudUser.uid, nextPrefs).catch((err) =>
        handleCloudActionError(err, 'No se pudo guardar el perfil visual en la nube.')
      );
    }
    pushToast(`Perfil visual cambiado a ${profile === 'ella' ? 'Ella' : 'Él'}`, 'info');
  };

  const handleChangeMode = (mode: LightingMode) => {
    if (mode === state.preferences.mode) return;
    const nextPrefs = { ...state.preferences, mode };
    setState((prev) => ({
      ...prev,
      preferences: nextPrefs,
    }));
    if (cloudUser) {
      void updateCloudPreferences(cloudUser.uid, nextPrefs).catch((err) =>
        handleCloudActionError(err, 'No se pudo guardar el modo de iluminación en la nube.')
      );
    }
    pushToast(`Tema cambiado a ${mode === 'dark' ? 'Modo Noche' : 'Modo Día'}`, 'info');
  };

  const handleChangeCurrency = (currency: CurrencyCode) => {
    const nextPrefs = { ...state.preferences, currency };
    setState((prev) => ({
      ...prev,
      preferences: nextPrefs,
    }));
    if (cloudUser) {
      void updateCloudPreferences(cloudUser.uid, nextPrefs).catch((err) =>
        handleCloudActionError(err, 'No se pudo guardar la moneda en la nube.')
      );
    }
    pushToast(`Moneda configurada en ${currency}`, 'info');
  };

  // Manejadores de gastos y pagos (modo nube Firestore o localStorage)
  const handleCreateExpense = (input: CreateExpenseInput) => {
    const created = createExpenseRecord(input);
    if (cloudUser && household) {
      void createExpenseInCloud(household.id, cloudUser.uid, created)
        .then(() => {
          pushToast(`Gasto "${created.title}" sincronizado en Firestore`, 'success');
        })
        .catch((err) => {
          handleCloudActionError(err, 'No se pudo guardar el gasto en Firestore.');
        });
      return;
    }

    setState((prev) => ({
      ...prev,
      expenses: [created, ...prev.expenses],
    }));
    pushToast(`Gasto "${created.title}" registrado`, 'success');
  };

  const handlePayNextInstallment = (expense: Expense) => {
    const nextAmount = getNextInstallmentPaymentAmount(expense);
    if (nextAmount <= 0) return;
    const payer = getSuggestedPayer(expense);
    const result = applyPaymentToState(state.expenses, state.payments, {
      expenseId: expense.id,
      amount: nextAmount,
      paidBy: payer,
      date: getTodayISO(),
      isInstallmentPayment: true,
    });
    if (!result.createdPayment) return;

    const cuotaText =
      result.createdPayment.installmentNumber && result.createdPayment.installmentTotal
        ? `Cuota ${result.createdPayment.installmentNumber} de ${result.createdPayment.installmentTotal}`
        : 'Pago';

    if (cloudUser && household) {
      const updatedExp = result.expenses.find((e) => e.id === expense.id);
      if (!updatedExp) return;
      void applyPaymentInCloud(household.id, cloudUser.uid, updatedExp, result.createdPayment)
        .then(() => {
          pushToast(
            `${cuotaText} pagada (${formatCurrency(result.createdPayment!.amount, state.preferences.currency)}) por ${getPartnerLabel(payer)}`,
            'success'
          );
        })
        .catch((err) => {
          handleCloudActionError(err, 'No se pudo registrar el pago de la cuota en Firestore.');
        });
      return;
    }

    setState((prev) => ({
      ...prev,
      expenses: result.expenses,
      payments: result.payments,
    }));

    pushToast(
      `${cuotaText} pagada (${formatCurrency(result.createdPayment.amount, state.preferences.currency)}) por ${getPartnerLabel(payer)}`,
      'success'
    );
  };

  const handleConfirmPartialPayment = (payload: {
    expenseId: string;
    amount: number;
    paidBy: Partner;
    date: string;
    note?: string;
    isInstallmentPayment?: boolean;
  }) => {
    const result = applyPaymentToState(state.expenses, state.payments, payload);
    if (!result.createdPayment) return;

    if (cloudUser && household) {
      const updatedExp = result.expenses.find((e) => e.id === payload.expenseId);
      if (!updatedExp) return;
      void applyPaymentInCloud(household.id, cloudUser.uid, updatedExp, result.createdPayment)
        .then(() => {
          pushToast(
            `Abono registrado con éxito (${formatCurrency(result.createdPayment!.amount, state.preferences.currency)})`,
            'success'
          );
        })
        .catch((err) => {
          handleCloudActionError(err, 'No se pudo guardar el abono en Firestore.');
        });
      return;
    }

    setState((prev) => ({
      ...prev,
      expenses: result.expenses,
      payments: result.payments,
    }));

    pushToast(
      `Abono registrado con éxito (${formatCurrency(result.createdPayment.amount, state.preferences.currency)})`,
      'success'
    );
  };

  const handleConfirmDeleteHistory = (paymentId: string, revertDebt: boolean) => {
    const result = deletePaymentFromState(
      state.expenses,
      state.payments,
      paymentId,
      revertDebt
    );
    if (!result.removed) return;

    if (cloudUser && household) {
      const revertedExp = revertDebt
        ? result.expenses.find((e) => e.id === result.removed!.expenseId) ?? null
        : null;
      void deletePaymentInCloud(household.id, paymentId, revertedExp)
        .then(() => {
          pushToast(
            revertDebt
              ? 'Registro eliminado y saldo revertido en la deuda'
              : 'Registro eliminado del historial visual',
            'info'
          );
        })
        .catch((err) => {
          handleCloudActionError(err, 'No se pudo eliminar el movimiento en Firestore.');
        });
      return;
    }

    setState((prev) => ({
      ...prev,
      expenses: result.expenses,
      payments: result.payments,
    }));

    pushToast(
      revertDebt
        ? 'Registro eliminado y saldo revertido en la deuda'
        : 'Registro eliminado del historial visual',
      'info'
    );
  };

  const handleConfirmDeleteExpense = () => {
    if (!expenseToDelete) return;
    const title = expenseToDelete.title;
    const targetId = expenseToDelete.id;
    setExpenseToDelete(null);

    if (cloudUser && household) {
      const relatedPaymentIds = state.payments
        .filter((p) => p.expenseId === targetId)
        .map((p) => p.id);
      void deleteExpenseInCloud(household.id, targetId, relatedPaymentIds)
        .then(() => {
          pushToast(`Gasto "${title}" eliminado`, 'info');
        })
        .catch((err) => {
          handleCloudActionError(err, 'No se pudo eliminar el gasto en Firestore.');
        });
      return;
    }

    const result = deleteExpenseFromState(state.expenses, state.payments, targetId);
    setState((prev) => ({
      ...prev,
      expenses: result.expenses,
      payments: result.payments,
    }));
    pushToast(`Gasto "${title}" eliminado`, 'info');
  };

  // Respaldo JSON y limpieza de datos
  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `duo-finanzas-respaldo-${getTodayISO()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    pushToast('Respaldo JSON descargado con éxito', 'success');
  };

  const handleImportJson = (rawJson: string) => {
    const parsed = parseBackupJson(rawJson);
    if (!parsed.ok) {
      pushToast(parsed.error, 'warning');
      return;
    }

    if (cloudUser && household) {
      void uploadRecordsToCloud(
        household.id,
        cloudUser.uid,
        parsed.data.expenses,
        parsed.data.payments
      )
        .then(() => updateCloudPreferences(cloudUser.uid, parsed.data.preferences))
        .then(() => {
          setState((prev) => ({ ...prev, preferences: parsed.data.preferences }));
          pushToast(
            `Respaldo importado en Firestore (${parsed.data.expenses.length} gastos y ${parsed.data.payments.length} pagos)`,
            'success'
          );
        })
        .catch((err) => {
          handleCloudActionError(err, 'No se pudo importar el respaldo JSON a Firestore.');
        });
      return;
    }

    setState(parsed.data);
    pushToast(
      `Respaldo importado (${parsed.data.expenses.length} gastos y ${parsed.data.payments.length} pagos)`,
      'success'
    );
  };

  const handleConfirmClearAll = () => {
    if (cloudUser && household) {
      const expenseIds = state.expenses.map((e) => e.id);
      const paymentIds = state.payments.map((p) => p.id);
      void clearHouseholdDataInCloud(household.id, expenseIds, paymentIds)
        .then(() => {
          pushToast('Datos limpiados en Firestore. Listo para empezar desde cero', 'info');
        })
        .catch((err) => {
          handleCloudActionError(err, 'No se pudieron limpiar los datos en Firestore.');
        });
      return;
    }

    setState((prev) => ({
      ...prev,
      expenses: [],
      payments: [],
    }));
    pushToast('Datos limpiados. Listo para empezar desde cero', 'info');
  };

  const handleRestoreSampleData = () => {
    const sample = createSampleFinanceState();
    if (cloudUser && household) {
      void uploadRecordsToCloud(household.id, cloudUser.uid, sample.expenses, sample.payments)
        .then(() => {
          pushToast('Datos de ejemplo cargados en Firestore', 'info');
        })
        .catch((err) => {
          handleCloudActionError(err, 'No se pudieron cargar los datos de ejemplo en Firestore.');
        });
      return;
    }

    setState((prev) => ({
      ...sample,
      preferences: prev.preferences,
    }));
    pushToast('Datos de ejemplo cargados nuevamente', 'info');
  };

  // Manejadores de autenticación y espacio compartido Firestore
  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      pushToast('Conectado con Google · Sincronización con Firestore activa', 'success');
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        pushToast('Inicio de sesión cancelado', 'info');
        return;
      }
      if (code === 'auth/popup-blocked') {
        pushToast('El navegador bloqueó la ventana de Google. Permite ventanas emergentes.', 'warning');
        return;
      }
      handleCloudActionError(err, 'No se pudo iniciar sesión con Google.');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutGoogle();
      pushToast('Sesión cerrada · Volviste al modo local', 'info');
    } catch (err) {
      handleCloudActionError(err, 'No se pudo cerrar la sesión.');
    }
  };

  const handleJoinByCode = async (code: string) => {
    if (!cloudUser) return;
    try {
      const result = await joinHouseholdByInviteCode(cloudUser, code);
      if (!result.ok) {
        pushToast(result.error, 'warning');
        return;
      }
      setHousehold(result.household);
      pushToast('Espacio compartido vinculado con éxito', 'success');
    } catch (err) {
      handleCloudActionError(err, 'No se pudo unir al espacio compartido.');
    }
  };

  const handleUploadLocalToCloud = async () => {
    if (!cloudUser || !household) return;
    const local = loadFinanceState();
    if (local.expenses.length === 0) return;
    try {
      await uploadRecordsToCloud(household.id, cloudUser.uid, local.expenses, local.payments);
      pushToast(
        `${local.expenses.length} gastos locales sincronizados en Firestore`,
        'success'
      );
    } catch (err) {
      handleCloudActionError(err, 'No se pudieron subir los datos locales a Firestore.');
    }
  };

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* ====================================================================
          SIDEBAR ESCRITORIO (>= 1024px)
          ==================================================================== */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 z-30 justify-between p-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderRight: '1px solid var(--border-hairline)',
        }}
        aria-label="Navegación principal"
      >
        <div className="flex flex-col gap-7">
          {/* Marca limpia de una sola línea */}
          <div className="px-2 pt-1">
            <span className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              Dúo
            </span>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Secciones">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className="theme-btn min-h-[44px] px-3.5 text-sm font-medium flex items-center gap-3 text-left cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Acceso rápido a cuenta Firestore + Selector de Perfil y Modo */}
        <div
          className="pt-4 flex flex-col gap-3.5"
          style={{ borderTop: '1px solid var(--border-hairline)' }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('respaldo')}
            className="theme-btn min-h-[40px] px-3 text-xs font-medium flex items-center gap-2.5 text-left cursor-pointer"
            style={{
              backgroundColor: cloudUser ? 'var(--status-positive-soft)' : 'var(--bg-subtle)',
              color: cloudUser ? 'var(--status-positive)' : 'var(--text-secondary)',
            }}
          >
            <Cloud className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {cloudUser
                ? cloudUser.displayName?.split(' ')[0] || 'Firestore activo'
                : 'Conectar Firestore'}
            </span>
          </button>
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--text-muted)] px-1">
              Perfil visual
            </span>
            <div
              className="grid grid-cols-2 gap-1 p-1 theme-control"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
              role="group"
              aria-label="Selector de perfil visual"
            >
              <button
                type="button"
                onClick={() => handleChangeProfile('ella')}
                aria-pressed={state.preferences.profile === 'ella'}
                className="theme-btn min-h-[34px] text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor:
                    state.preferences.profile === 'ella' ? 'var(--bg-segment-active)' : 'transparent',
                  color:
                    state.preferences.profile === 'ella'
                      ? 'var(--text-primary)'
                      : 'var(--text-muted)',
                  boxShadow:
                    state.preferences.profile === 'ella' ? 'var(--shadow-card)' : 'none',
                }}
              >
                Ella
              </button>
              <button
                type="button"
                onClick={() => handleChangeProfile('el')}
                aria-pressed={state.preferences.profile === 'el'}
                className="theme-btn min-h-[34px] text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor:
                    state.preferences.profile === 'el' ? 'var(--bg-segment-active)' : 'transparent',
                  color:
                    state.preferences.profile === 'el'
                      ? 'var(--text-primary)'
                      : 'var(--text-muted)',
                  boxShadow:
                    state.preferences.profile === 'el' ? 'var(--shadow-card)' : 'none',
                }}
              >
                Él
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--text-muted)] px-1">
              Iluminación
            </span>
            <div
              className="grid grid-cols-2 gap-1 p-1 theme-control"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
              role="group"
              aria-label="Selector de modo de iluminación"
            >
              <button
                type="button"
                onClick={() => handleChangeMode('light')}
                aria-pressed={state.preferences.mode === 'light'}
                className="theme-btn min-h-[34px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor:
                    state.preferences.mode === 'light' ? 'var(--bg-segment-active)' : 'transparent',
                  color:
                    state.preferences.mode === 'light'
                      ? 'var(--text-primary)'
                      : 'var(--text-muted)',
                  boxShadow:
                    state.preferences.mode === 'light' ? 'var(--shadow-card)' : 'none',
                }}
              >
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Día</span>
              </button>
              <button
                type="button"
                onClick={() => handleChangeMode('dark')}
                aria-pressed={state.preferences.mode === 'dark'}
                className="theme-btn min-h-[34px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor:
                    state.preferences.mode === 'dark' ? 'var(--bg-segment-active)' : 'transparent',
                  color:
                    state.preferences.mode === 'dark'
                      ? 'var(--text-primary)'
                      : 'var(--text-muted)',
                  boxShadow:
                    state.preferences.mode === 'dark' ? 'var(--shadow-card)' : 'none',
                }}
              >
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Noche</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          BARRA SUPERIOR MÓVIL (< 1024px) — Compacta 52px
          ==================================================================== */}
      <header
        className="lg:hidden sticky top-0 z-30 h-[52px] px-4 flex items-center justify-between gap-4 backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
          borderBottom: '1px solid var(--border-hairline)',
        }}
      >
        <span className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0">
          Dúo
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              handleChangeProfile(state.preferences.profile === 'ella' ? 'el' : 'ella')
            }
            className="theme-btn min-h-[40px] px-3 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-primary)',
            }}
            aria-label={`Cambiar perfil visual (actual: ${state.preferences.profile === 'ella' ? 'Ella' : 'Él'})`}
          >
            {state.preferences.profile === 'ella' ? 'Ella' : 'Él'}
          </button>

          <button
            type="button"
            onClick={() =>
              handleChangeMode(state.preferences.mode === 'light' ? 'dark' : 'light')
            }
            className="theme-btn min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-primary)',
            }}
            aria-label={
              state.preferences.mode === 'light'
                ? 'Cambiar a Modo Noche'
                : 'Cambiar a Modo Día'
            }
          >
            {state.preferences.mode === 'light' ? (
              <Moon className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Sun className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* ====================================================================
          ÁREA PRINCIPAL DE CONTENIDO
          ==================================================================== */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top bar escritorio */}
        <header
          className="hidden lg:flex items-center justify-between gap-8 h-16 px-8 sticky top-0 z-20 backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 88%, transparent)',
            borderBottom: '1px solid var(--border-hairline)',
          }}
        >
          <h1 className="font-display text-xl font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0">
            {TAB_TITLES[activeTab]}
          </h1>

          <button
            type="button"
            onClick={() => setIsExpenseModalOpen(true)}
            className="theme-btn min-h-[40px] px-4 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
            }}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Nuevo gasto</span>
          </button>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:py-8 flex flex-col gap-6">
          {/* Cabecera contextual móvil con acción principal */}
          <div className="flex lg:hidden items-center justify-between gap-3">
            <h1 className="font-display text-xl font-semibold tracking-tight text-[var(--text-primary)] truncate">
              {TAB_TITLES[activeTab]}
            </h1>
            <button
              type="button"
              onClick={() => setIsExpenseModalOpen(true)}
              className="theme-btn min-h-[42px] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Nuevo gasto</span>
            </button>
          </div>

          {/* Aviso sutil cuando existen datos de ejemplo con botón directo para limpiar */}
          {hasSampleData && activeTab !== 'respaldo' && (
            <div
              className="px-4 py-3 theme-control flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <p className="text-xs text-[var(--text-secondary)]">
                Estás viendo 3 gastos de ejemplo para explorar la aplicación. Puedes limpiarlos cuando quieras empezar con tus propios datos.
              </p>
              <button
                type="button"
                onClick={() => setIsClearConfirmOpen(true)}
                className="theme-btn min-h-[36px] px-3 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Limpiar datos de prueba</span>
              </button>
            </div>
          )}

          {/* ==================== PESTAÑA 1: RESUMEN ==================== */}
          {activeTab === 'resumen' && (
            <div className="flex flex-col gap-7">
              <KpiOverview summary={summary} currency={state.preferences.currency} />

              {state.expenses.length === 0 ? (
                <EmptyState
                  icon={<WalletCards className="w-7 h-7" />}
                  title="Comiencen a registrar sus gastos compartidos"
                  description="Agrega compras del hogar, supermercado o gastos en cuotas para llevar el control de tus pagos y cuotas."
                  actionLabel="Registrar primer gasto"
                  onAction={() => setIsExpenseModalOpen(true)}
                />
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
                  {/* Columna izquierda: Deudas y cuotas activas */}
                  <div className="xl:col-span-2 flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                        Deudas y cuotas activas
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('gastos')}
                        className="text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap hover:underline"
                        style={{ color: 'var(--accent-text)' }}
                      >
                        <span>Ver todos ({state.expenses.length})</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {activeExpenses.length === 0 ? (
                      <EmptyState
                        icon={<WalletCards className="w-7 h-7" />}
                        title="Todas las cuentas están saldadas"
                        description="No tienen deudas pendientes en este momento. Puedes revisar el historial o agregar un nuevo gasto."
                        actionLabel="Agregar nuevo gasto"
                        onAction={() => setIsExpenseModalOpen(true)}
                      />
                    ) : (
                      <div className="flex flex-col gap-4">
                        {activeExpenses.map((exp) => (
                          <ExpenseCard
                            key={exp.id}
                            expense={exp}
                            currency={state.preferences.currency}
                            onPayNextInstallment={handlePayNextInstallment}
                            onOpenPaymentModal={setPaymentModalExpense}
                            onRequestDeleteExpense={setExpenseToDelete}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Columna derecha: Últimos pagos registrados */}
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                        Últimos pagos
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('historial')}
                        className="text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap hover:underline"
                        style={{ color: 'var(--accent-text)' }}
                      >
                        <span>Historial</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {state.payments.length === 0 ? (
                      <div className="theme-surface p-6 text-center">
                        <p className="text-sm font-medium text-[var(--text-secondary)]">
                          Sin abonos recientes
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                          Al pagar una cuota o abonar, el movimiento aparecerá aquí.
                        </p>
                      </div>
                    ) : (
                      <div className="theme-surface overflow-hidden">
                        <ul className="divide-y divide-[var(--border-hairline)]">
                          {state.payments.slice(0, 5).map((pmt) => (
                            <li
                              key={pmt.id}
                              className="px-4 py-3.5 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                                  {pmt.expenseTitle}
                                </p>
                                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                                  {formatShortDate(pmt.date)} · {getPartnerLabel(pmt.paidBy)}
                                  {pmt.installmentNumber && pmt.installmentTotal
                                    ? ` · Cuota ${pmt.installmentNumber}/${pmt.installmentTotal}`
                                    : ''}
                                </p>
                              </div>
                              <span
                                className="font-mono-tabular text-sm font-semibold shrink-0"
                                style={{ color: 'var(--status-positive)' }}
                              >
                                +{formatCurrency(pmt.amount, state.preferences.currency)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== PESTAÑA 2: GASTOS Y CUOTAS ==================== */}
          {activeTab === 'gastos' && (
            <section className="flex flex-col gap-5" aria-label="Listado de gastos compartidos">
              {/* Filtros y búsqueda */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div
                  className="inline-flex items-center gap-1 p-1 theme-control self-start"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                  role="tablist"
                  aria-label="Filtrar gastos por estado"
                >
                  {(
                    [
                      { id: 'active', label: `Pendientes (${summary.activeCount})` },
                      { id: 'all', label: `Todos (${state.expenses.length})` },
                      { id: 'settled', label: `Liquidados (${summary.settledCount})` },
                    ] as const
                  ).map((tab) => {
                    const active = statusFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setStatusFilter(tab.id)}
                        className="theme-btn min-h-[38px] px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--bg-segment-active)' : 'transparent',
                          color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                          boxShadow: active ? 'var(--shadow-card)' : 'none',
                        }}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="relative">
                    <Search
                      className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar gasto..."
                      aria-label="Buscar gasto por nombre o categoría"
                      className="w-full sm:w-52 min-h-[40px] pl-9 pr-3 text-xs theme-control text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    />
                  </div>

                  <select
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(e.target.value as ExpenseCategory | 'Todas')
                    }
                    aria-label="Filtrar por categoría"
                    className="min-h-[40px] px-3 text-xs font-medium theme-control text-[var(--text-primary)]"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <option value="Todas">Todas las categorías</option>
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredExpenses.length === 0 ? (
                <EmptyState
                  icon={<Receipt className="w-7 h-7" />}
                  title={
                    state.expenses.length === 0
                      ? 'Aún no hay gastos registrados'
                      : 'Ningún gasto coincide con el filtro'
                  }
                  description={
                    state.expenses.length === 0
                      ? 'Crea tu primer gasto compartido para llevar el control de cuotas y pagos.'
                      : 'Prueba cambiando la categoría, el estado o el texto de búsqueda.'
                  }
                  actionLabel={state.expenses.length === 0 ? 'Registrar primer gasto' : undefined}
                  onAction={
                    state.expenses.length === 0 ? () => setIsExpenseModalOpen(true) : undefined
                  }
                />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {filteredExpenses.map((exp) => (
                    <ExpenseCard
                      key={exp.id}
                      expense={exp}
                      currency={state.preferences.currency}
                      onPayNextInstallment={handlePayNextInstallment}
                      onOpenPaymentModal={setPaymentModalExpense}
                      onRequestDeleteExpense={setExpenseToDelete}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ==================== PESTAÑA 3: HISTORIAL ==================== */}
          {activeTab === 'historial' && (
            <HistoryView
              expenses={state.expenses}
              payments={state.payments}
              currency={state.preferences.currency}
              onRequestDeletePayment={setHistoryToDelete}
              onOpenNewExpense={() => setIsExpenseModalOpen(true)}
            />
          )}

          {/* ==================== PESTAÑA 4: NUBE Y RESPALDO ==================== */}
          {activeTab === 'respaldo' && (
            <BackupSettingsView
              preferences={state.preferences}
              expenseCount={state.expenses.length}
              paymentCount={state.payments.length}
              hasSampleData={hasSampleData}
              authReady={authReady}
              cloudUser={cloudUser}
              household={household}
              members={members}
              isSyncing={isSyncing}
              localBackupCount={localBackupCount}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onJoinByCode={handleJoinByCode}
              onUploadLocalToCloud={handleUploadLocalToCloud}
              onChangeProfile={handleChangeProfile}
              onChangeMode={handleChangeMode}
              onChangeCurrency={handleChangeCurrency}
              onExportJson={handleExportJson}
              onImportJson={handleImportJson}
              onRequestClearData={() => setIsClearConfirmOpen(true)}
              onRestoreSampleData={handleRestoreSampleData}
            />
          )}
        </main>
      </div>

      {/* ====================================================================
          BARRA DE NAVEGACIÓN INFERIOR MÓVIL (< 1024px) — 60px (total sticky 112px <= 15%)
          ==================================================================== */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] grid grid-cols-4 items-center backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 94%, transparent)',
          borderTop: '1px solid var(--border-hairline)',
        }}
        aria-label="Navegación móvil"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className="min-h-[48px] flex flex-col items-center justify-center gap-1 cursor-pointer"
              style={{
                color: active ? 'var(--accent-text)' : 'var(--text-muted)',
              }}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] font-medium leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ====================================================================
          MODALES Y TOASTS
          ==================================================================== */}
      <ExpenseModal
        isOpen={isExpenseModalOpen}
        currency={state.preferences.currency}
        defaultPayer={state.preferences.profile}
        onClose={() => setIsExpenseModalOpen(false)}
        onSubmit={handleCreateExpense}
      />

      <PaymentModal
        expense={paymentModalExpense}
        currency={state.preferences.currency}
        onClose={() => setPaymentModalExpense(null)}
        onConfirmPayment={handleConfirmPartialPayment}
      />

      <DeleteHistoryModal
        payment={historyToDelete}
        currency={state.preferences.currency}
        onClose={() => setHistoryToDelete(null)}
        onConfirm={handleConfirmDeleteHistory}
      />

      <ConfirmModal
        isOpen={Boolean(expenseToDelete)}
        title="Eliminar gasto compartido"
        description={
          expenseToDelete
            ? `¿Deseas eliminar "${expenseToDelete.title}" junto con sus registros de pago asociados? Esta acción actualizará la deuda pendiente y el total pagado.`
            : ''
        }
        confirmLabel="Eliminar gasto"
        onClose={() => setExpenseToDelete(null)}
        onConfirm={handleConfirmDeleteExpense}
      />

      <ConfirmModal
        isOpen={isClearConfirmOpen}
        title={hasSampleData ? 'Limpiar datos de prueba' : 'Vaciar todos los datos'}
        description="Se eliminarán los gastos actuales y su historial de pagos para dejar la aplicación lista desde cero. Si deseas conservar una copia, exporta primero el respaldo JSON."
        confirmLabel="Limpiar todo"
        onClose={() => setIsClearConfirmOpen(false)}
        onConfirm={handleConfirmClearAll}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
