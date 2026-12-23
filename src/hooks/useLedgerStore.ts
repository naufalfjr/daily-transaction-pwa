import { useCallback, useEffect, useState } from 'react';
import type { AccountType, InitialBalance, LedgerState, MonthlyCheckpoint, Transaction } from '../types/finance';

const STORAGE_KEY = 'kas_harian_ledger_v1';

const DEFAULT_STATE: LedgerState = {
  initialBalance: {
    wallet: 0,
    mbank: 0,
  },
  transactions: [],
};

function loadState(): LedgerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<LedgerState>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.initialBalance ||
      !Array.isArray(parsed.transactions)
    ) {
      return DEFAULT_STATE;
    }
    return {
      initialBalance: {
        wallet: Number(parsed.initialBalance.wallet) || 0,
        mbank: Number(parsed.initialBalance.mbank) || 0,
      },
      transactions: parsed.transactions,
      monthlyCheckpoints:
        parsed.monthlyCheckpoints && typeof parsed.monthlyCheckpoints === 'object'
          ? parsed.monthlyCheckpoints
          : undefined,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function useLedgerStore() {
  const [state, setState] = useState<LedgerState>(() => loadState());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors silently
    }
  }, [state]);

  const addTransaction = useCallback((txInput: Omit<Transaction, 'id' | 'createdAt'>) => {
    const id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `tx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const newTx: Transaction = {
      ...txInput,
      id,
      createdAt: Date.now(),
    };

    setState((prev) => ({
      ...prev,
      transactions: [newTx, ...prev.transactions],
    }));
  }, []);

  const updateTransaction = useCallback((updated: Transaction) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) => (tx.id === updated.id ? updated : tx)),
    }));
  }, []);

  const deleteTransaction = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => tx.id !== id),
    }));
  }, []);

  const toggleTransactionLock = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) =>
        tx.id === id ? { ...tx, isLocked: !tx.isLocked } : tx
      ),
    }));
  }, []);

  const toggleDateLock = useCallback((date: string, locked: boolean) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) =>
        tx.date === date ? { ...tx, isLocked: locked } : tx
      ),
    }));
  }, []);

  const updateInitialBalance = useCallback((initialBalance: InitialBalance) => {
    setState((prev) => ({
      ...prev,
      initialBalance,
    }));
  }, []);

  const setMonthlyCheckpoint = useCallback(
    (monthKey: string, account: AccountType, amount: number | null) => {
      setState((prev) => {
        const nextCheckpoints: Record<string, MonthlyCheckpoint> = {
          ...(prev.monthlyCheckpoints ?? {}),
        };
        const currentEntry: MonthlyCheckpoint = { ...(nextCheckpoints[monthKey] ?? {}) };

        if (amount === null) {
          delete currentEntry[account];
        } else {
          currentEntry[account] = amount;
        }

        if (currentEntry.wallet === undefined && currentEntry.mbank === undefined) {
          delete nextCheckpoints[monthKey];
        } else {
          nextCheckpoints[monthKey] = currentEntry;
        }

        return {
          ...prev,
          monthlyCheckpoints: Object.keys(nextCheckpoints).length > 0 ? nextCheckpoints : undefined,
        };
      });
    },
    []
  );

  const importState = useCallback((nextState: LedgerState) => {
    setState(nextState);
  }, []);

  return {
    state,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    toggleTransactionLock,
    toggleDateLock,
    updateInitialBalance,
    setMonthlyCheckpoint,
    importState,
  };
}
