import type { FinanceState } from '../types/finance';
import { createSampleFinanceState, parseBackupJson } from './finance';

export const STORAGE_KEY = 'duo_finanzas_pareja_v1';

/**
 * Carga el estado completo desde localStorage o inicializa con datos de ejemplo.
 */
export function loadFinanceState(): FinanceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createSampleFinanceState();
      saveFinanceState(initial);
      return initial;
    }
    const parsed = parseBackupJson(raw);
    if (parsed.ok) {
      return parsed.data;
    }
    const fallback = createSampleFinanceState();
    saveFinanceState(fallback);
    return fallback;
  } catch {
    return createSampleFinanceState();
  }
}

/**
 * Persiste el estado estructurado en localStorage.
 */
export function saveFinanceState(state: FinanceState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Silenciar en caso de cuota excedida o navegación privada estricta
  }
}
