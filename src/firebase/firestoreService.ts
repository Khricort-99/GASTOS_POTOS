import {
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, googleProvider } from './config';
import { handleFirestoreError, OperationType } from './errors';
import {
  buildSafeExpensePayload,
  buildSafePaymentPayload,
  generateInviteCode,
  isValidCategory,
  isValidCurrency,
  isValidInviteCode,
  isValidPartner,
  normalizeInviteCode,
  sanitizeDisplayName,
} from './validation';
import type {
  Expense,
  PaymentRecord,
  UserPreferences,
} from '../types/finance';
import { createId, getTodayISO } from '../utils/finance';

export interface CloudHousehold {
  id: string;
  name: string;
  ownerId: string;
  inviteCode: string;
}

export interface CloudMember {
  uid: string;
  displayName: string;
  role: 'owner' | 'partner';
}

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  activeHouseholdId: string;
  preferences: UserPreferences;
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

/**
 * Loads the user's cloud profile and active household, or atomically provisions a
 * brand-new household + invite code + membership on first Google sign-in.
 */
export async function ensureUserAndHousehold(
  user: User,
  localPreferences: UserPreferences
): Promise<{ userProfile: CloudUserProfile; household: CloudHousehold; isNewHousehold: boolean }> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (userSnap.exists()) {
    const data = userSnap.data();
    const householdId = String(data.activeHouseholdId);
    const householdPath = `households/${householdId}`;
    let hhSnap;
    try {
      hhSnap = await getDoc(doc(db, 'households', householdId));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, householdPath);
    }

    if (hhSnap.exists()) {
      const hhData = hhSnap.data();
      return {
        userProfile: {
          uid: user.uid,
          displayName: sanitizeDisplayName(data.displayName),
          activeHouseholdId: householdId,
          preferences: {
            profile: data.profile === 'el' ? 'el' : 'ella',
            mode: data.mode === 'dark' ? 'dark' : 'light',
            currency: isValidCurrency(data.currency) ? data.currency : localPreferences.currency,
          },
        },
        household: {
          id: householdId,
          name: String(hhData.name || 'Nuestro hogar'),
          ownerId: String(hhData.ownerId || user.uid),
          inviteCode: String(hhData.inviteCode || ''),
        },
        isNewHousehold: false,
      };
    }
  }

  // First-time bootstrap: create household, owner member, invite code, and user doc atomically
  const householdId = createId('hh');
  const inviteCode = generateInviteCode();
  const displayName = sanitizeDisplayName(user.displayName || user.email?.split('@')[0]);
  const householdName = 'Finanzas en pareja';

  const batch = writeBatch(db);
  batch.set(doc(db, 'households', householdId), {
    name: householdName,
    ownerId: user.uid,
    inviteCode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'households', householdId, 'members', user.uid), {
    uid: user.uid,
    displayName,
    role: 'owner',
    joinedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'inviteCodes', inviteCode), {
    code: inviteCode,
    householdId,
    householdName,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(userRef, {
    uid: user.uid,
    displayName,
    activeHouseholdId: householdId,
    profile: localPreferences.profile,
    mode: localPreferences.mode,
    currency: localPreferences.currency,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `households/${householdId}`);
  }

  return {
    userProfile: {
      uid: user.uid,
      displayName,
      activeHouseholdId: householdId,
      preferences: localPreferences,
    },
    household: {
      id: householdId,
      name: householdName,
      ownerId: user.uid,
      inviteCode,
    },
    isNewHousehold: true,
  };
}

/**
 * Joins an existing partner's household using an exact 8-char invite code.
 */
export async function joinHouseholdByInviteCode(
  user: User,
  rawCode: string
): Promise<{ ok: true; household: CloudHousehold } | { ok: false; error: string }> {
  const code = normalizeInviteCode(rawCode);
  if (!isValidInviteCode(code)) {
    return { ok: false, error: 'El código debe tener exactamente 8 caracteres alfanuméricos.' };
  }

  const invitePath = `inviteCodes/${code}`;
  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'inviteCodes', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, invitePath);
  }

  if (!inviteSnap.exists()) {
    return { ok: false, error: 'No se encontró ningún espacio compartido con ese código.' };
  }

  const inviteData = inviteSnap.data();
  const targetHouseholdId = String(inviteData.householdId);
  const memberRef = doc(db, 'households', targetHouseholdId, 'members', user.uid);
  const userRef = doc(db, 'users', user.uid);

  let alreadyMemberSnap;
  try {
    alreadyMemberSnap = await getDoc(memberRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `households/${targetHouseholdId}/members/${user.uid}`);
  }

  const batch = writeBatch(db);
  if (!alreadyMemberSnap.exists()) {
    batch.set(memberRef, {
      uid: user.uid,
      displayName: sanitizeDisplayName(user.displayName || user.email?.split('@')[0]),
      role: 'partner',
      inviteCodeUsed: code,
      joinedAt: serverTimestamp(),
    });
  }
  batch.update(userRef, {
    activeHouseholdId: targetHouseholdId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `households/${targetHouseholdId}/members/${user.uid}`);
  }

  const hhSnap = await getDoc(doc(db, 'households', targetHouseholdId)).catch((error) =>
    handleFirestoreError(error, OperationType.GET, `households/${targetHouseholdId}`)
  );
  const hhData = hhSnap.data();

  return {
    ok: true,
    household: {
      id: targetHouseholdId,
      name: String(hhData?.name || inviteData.householdName || 'Finanzas en pareja'),
      ownerId: String(hhData?.ownerId || inviteData.createdBy || ''),
      inviteCode: String(hhData?.inviteCode || code),
    },
  };
}

export async function updateCloudPreferences(
  uid: string,
  preferences: UserPreferences
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      profile: preferences.profile,
      mode: preferences.mode,
      currency: preferences.currency,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createExpenseInCloud(
  householdId: string,
  uid: string,
  expense: Expense
): Promise<void> {
  const path = `households/${householdId}/expenses/${expense.id}`;
  const payload = {
    ...buildSafeExpensePayload(expense, householdId, uid),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const batch = writeBatch(db);
  batch.set(doc(db, 'households', householdId, 'expenses', expense.id), payload);
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function applyPaymentInCloud(
  householdId: string,
  uid: string,
  updatedExpense: Expense,
  createdPayment: PaymentRecord
): Promise<void> {
  const expensePath = `households/${householdId}/expenses/${updatedExpense.id}`;
  const batch = writeBatch(db);

  batch.update(doc(db, 'households', householdId, 'expenses', updatedExpense.id), {
    elPaidAmount: updatedExpense.elPaidAmount,
    ellaPaidAmount: updatedExpense.ellaPaidAmount,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'households', householdId, 'payments', createdPayment.id), {
    ...buildSafePaymentPayload(createdPayment, householdId, uid),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, expensePath);
  }
}

export async function deletePaymentInCloud(
  householdId: string,
  paymentId: string,
  revertedExpense: Expense | null
): Promise<void> {
  const paymentPath = `households/${householdId}/payments/${paymentId}`;
  const batch = writeBatch(db);

  batch.delete(doc(db, 'households', householdId, 'payments', paymentId));
  if (revertedExpense) {
    batch.update(doc(db, 'households', householdId, 'expenses', revertedExpense.id), {
      elPaidAmount: revertedExpense.elPaidAmount,
      ellaPaidAmount: revertedExpense.ellaPaidAmount,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, paymentPath);
  }
}

export async function deleteExpenseInCloud(
  householdId: string,
  expenseId: string,
  relatedPaymentIds: string[]
): Promise<void> {
  const expensePath = `households/${householdId}/expenses/${expenseId}`;
  const batch = writeBatch(db);

  batch.delete(doc(db, 'households', householdId, 'expenses', expenseId));
  for (const pid of relatedPaymentIds.slice(0, 450)) {
    batch.delete(doc(db, 'households', householdId, 'payments', pid));
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, expensePath);
  }
}

export async function clearHouseholdDataInCloud(
  householdId: string,
  expenseIds: string[],
  paymentIds: string[]
): Promise<void> {
  const allRefs = [
    ...paymentIds.map((id) => doc(db, 'households', householdId, 'payments', id)),
    ...expenseIds.map((id) => doc(db, 'households', householdId, 'expenses', id)),
  ];

  // Commit in chunks of 400 to respect Firestore's 500-write batch limit
  for (let i = 0; i < allRefs.length; i += 400) {
    const batch = writeBatch(db);
    for (const ref of allRefs.slice(i, i + 400)) {
      batch.delete(ref);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `households/${householdId}/expenses`);
    }
  }
}

export async function uploadRecordsToCloud(
  householdId: string,
  uid: string,
  expenses: Expense[],
  payments: PaymentRecord[]
): Promise<void> {
  // Expenses first so payment rules can verify referenced expense existence
  for (let i = 0; i < expenses.length; i += 400) {
    const batch = writeBatch(db);
    for (const exp of expenses.slice(i, i + 400)) {
      batch.set(doc(db, 'households', householdId, 'expenses', exp.id), {
        ...buildSafeExpensePayload(exp, householdId, uid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `households/${householdId}/expenses`);
    }
  }

  const expenseIdSet = new Set(expenses.map((e) => e.id));
  const validPayments = payments.filter((p) => expenseIdSet.has(p.expenseId));

  for (let i = 0; i < validPayments.length; i += 400) {
    const batch = writeBatch(db);
    for (const pmt of validPayments.slice(i, i + 400)) {
      batch.set(doc(db, 'households', householdId, 'payments', pmt.id), {
        ...buildSafePaymentPayload(pmt, householdId, uid),
        createdAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `households/${householdId}/payments`);
    }
  }
}

export interface HouseholdSubscriptions {
  onExpenses: (expenses: Expense[]) => void;
  onPayments: (payments: PaymentRecord[]) => void;
  onMembers: (members: CloudMember[]) => void;
  onError: (err: Error) => void;
}

/**
 * Attaches real-time Firestore onSnapshot listeners for expenses, payments, and members.
 * Must only be called when auth is ready and user is authenticated.
 */
export function subscribeToHouseholdData(
  householdId: string,
  callbacks: HouseholdSubscriptions
): Unsubscribe {
  const expensesPath = `households/${householdId}/expenses`;
  const paymentsPath = `households/${householdId}/payments`;
  const membersPath = `households/${householdId}/members`;

  const unsubExpenses = onSnapshot(
    query(collection(db, 'households', householdId, 'expenses'), orderBy('createdAt', 'desc')),
    (snapshot) => {
      const parsed: Expense[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          title: String(d.title || 'Gasto'),
          category: isValidCategory(d.category) ? d.category : 'Otros',
          totalAmount: Number(d.totalAmount || 0),
          paidBy: isValidPartner(d.paidBy) ? d.paidBy : 'ella',
          splitMode: d.splitMode === 'custom' ? 'custom' : '50/50',
          elShareAmount: Number(d.elShareAmount || 0),
          ellaShareAmount: Number(d.ellaShareAmount || 0),
          date: typeof d.date === 'string' ? d.date : getTodayISO(),
          isInstallment: Boolean(d.isInstallment),
          installmentCount: Math.max(1, Math.floor(Number(d.installmentCount || 1))),
          elPaidAmount: Number(d.elPaidAmount || 0),
          ellaPaidAmount: Number(d.ellaPaidAmount || 0),
          createdAt: timestampToIso(d.createdAt),
          isSample: Boolean(d.isSample),
        };
      });
      callbacks.onExpenses(parsed);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, expensesPath);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubPayments = onSnapshot(
    query(collection(db, 'households', householdId, 'payments'), orderBy('createdAt', 'desc')),
    (snapshot) => {
      const parsed: PaymentRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          expenseId: String(d.expenseId || ''),
          expenseTitle: String(d.expenseTitle || 'Gasto'),
          category: isValidCategory(d.category) ? d.category : 'Otros',
          amount: Number(d.amount || 0),
          paidBy: isValidPartner(d.paidBy) ? d.paidBy : 'el',
          date: typeof d.date === 'string' ? d.date : getTodayISO(),
          installmentNumber: typeof d.installmentNumber === 'number' ? d.installmentNumber : null,
          installmentTotal: typeof d.installmentTotal === 'number' ? d.installmentTotal : null,
          note: typeof d.note === 'string' ? d.note : undefined,
          createdAt: timestampToIso(d.createdAt),
          isSample: Boolean(d.isSample),
        };
      });
      callbacks.onPayments(parsed);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, paymentsPath);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubMembers = onSnapshot(
    collection(db, 'households', householdId, 'members'),
    (snapshot) => {
      const parsed: CloudMember[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          uid: docSnap.id,
          displayName: sanitizeDisplayName(d.displayName),
          role: d.role === 'owner' ? 'owner' : 'partner',
        };
      });
      callbacks.onMembers(parsed);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, membersPath);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  return () => {
    unsubExpenses();
    unsubPayments();
    unsubMembers();
  };
}
