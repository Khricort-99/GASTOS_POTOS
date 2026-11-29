export type Partner = 'el' | 'ella';

export type VisualProfile = 'ella' | 'el';

export type LightingMode = 'light' | 'dark';

export type ExpenseCategory =
  | 'Hogar'
  | 'Supermercado'
  | 'Salidas'
  | 'Viajes'
  | 'Servicios'
  | 'Otros';

export type SplitMode = '50/50' | 'custom';

export type CurrencyCode = 'CLP' | 'ARS' | 'COP' | 'MXN' | 'USD' | 'EUR';

export type ActiveTab = 'resumen' | 'gastos' | 'historial' | 'respaldo';

export type HistoryFilter = 'all' | 'el' | 'ella' | 'settled';

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  totalAmount: number;
  paidBy: Partner;
  splitMode: SplitMode;
  elShareAmount: number;
  ellaShareAmount: number;
  date: string; // YYYY-MM-DD
  isInstallment: boolean;
  installmentCount: number; // 1 for non-installment, >= 2 for installments
  elPaidAmount: number; // Cumulative payments credited to Él on this expense
  ellaPaidAmount: number; // Cumulative payments credited to Ella on this expense
  createdAt: string;
  isSample?: boolean;
}

export interface PaymentRecord {
  id: string;
  expenseId: string;
  expenseTitle: string;
  category: ExpenseCategory;
  amount: number;
  paidBy: Partner;
  date: string; // YYYY-MM-DD
  installmentNumber: number | null;
  installmentTotal: number | null;
  note?: string;
  createdAt: string;
  isSample?: boolean;
}

export interface UserPreferences {
  profile: VisualProfile;
  mode: LightingMode;
  currency: CurrencyCode;
}

export interface FinanceState {
  version: number;
  expenses: Expense[];
  payments: PaymentRecord[];
  preferences: UserPreferences;
}

export interface DashboardSummary {
  totalExpenses: number;
  totalPendingDebt: number;
  totalPaid: number;
  activeCount: number;
  settledCount: number;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning';
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Hogar',
  'Supermercado',
  'Salidas',
  'Viajes',
  'Servicios',
  'Otros',
];

export const CURRENCY_CONFIG: Record<
  CurrencyCode,
  { label: string; symbol: string; locale: string; decimals: number }
> = {
  CLP: { label: 'Peso Chileno ($ · sin decimales)', symbol: '$', locale: 'es-CL', decimals: 0 },
  ARS: { label: 'Peso Argentino ($ · separador punto)', symbol: '$', locale: 'es-AR', decimals: 0 },
  COP: { label: 'Peso Colombiano ($ · separador punto)', symbol: '$', locale: 'es-CO', decimals: 0 },
  MXN: { label: 'Peso Mexicano ($ · separador coma)', symbol: '$', locale: 'es-MX', decimals: 0 },
  USD: { label: 'Dólar Estadounidense (US$)', symbol: 'US$', locale: 'en-US', decimals: 2 },
  EUR: { label: 'Euro (€)', symbol: '€', locale: 'es-ES', decimals: 2 },
};
