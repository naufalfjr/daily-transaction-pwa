import type { AccountBalance, LedgerState, Transaction } from '../types/finance';

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

export function formatIDR(value: number): string {
  return idrFormatter.format(value);
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export function formatCompactIDR(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const jt = abs / 1_000_000;
    const formatted = Number.isInteger(jt) ? jt.toString() : jt.toFixed(1).replace('.', ',');
    return `${sign}${formatted}jt`;
  }
  if (abs >= 1_000) {
    const rb = Math.round(abs / 100) / 10;
    const formatted = Number.isInteger(rb) ? rb.toString() : rb.toFixed(1).replace('.', ',');
    return `${sign}${formatted}rb`;
  }
  return `${sign}${abs}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayISO().slice(0, 7);
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const monthIdx = Number(mStr) - 1;
  return `${MONTH_NAMES[monthIdx] ?? mStr} ${yStr}`;
}

export function formatDateHeader(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

const DATE_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateISO(value: unknown): value is string {
  return typeof value === 'string' && DATE_ISO_RE.test(value);
}

function toFiniteNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function getTransactionDelta(tx: Transaction): AccountBalance {
  const rawAmount = toFiniteNumber(tx.amount);
  switch (tx.type) {
    case 'expense': {
      const amt = Math.abs(rawAmount);
      return tx.account === 'mbank'
        ? { wallet: 0, mbank: -amt }
        : { wallet: -amt, mbank: 0 };
    }
    case 'income': {
      const amt = Math.abs(rawAmount);
      return tx.account === 'mbank'
        ? { wallet: 0, mbank: amt }
        : { wallet: amt, mbank: 0 };
    }
    case 'withdrawal': {
      const amt = Math.abs(rawAmount);
      return { wallet: amt, mbank: -amt };
    }
    case 'adjustment': {
      return tx.account === 'mbank'
        ? { wallet: 0, mbank: rawAmount }
        : { wallet: rawAmount, mbank: 0 };
    }
  }
}

export interface MonthlyLedgerSummary {
  openingBalance: AccountBalance;
  closingBalance: AccountBalance;
  carryOverBalance: AccountBalance;
  autoOpeningBalance: AccountBalance;
  hasCheckpoint: { wallet: boolean; mbank: boolean };
  monthTransactions: Transaction[];
  totalIncome: number;
  totalExpense: number;
  totalWithdrawal: number;
  totalAdjustment: number;
}

function findLatestCheckpoint(
  checkpoints: LedgerState['monthlyCheckpoints'],
  account: 'wallet' | 'mbank',
  upToMonth: string
): { monthKey: string; value: number } | null {
  if (!checkpoints) return null;
  let latestMonth: string | null = null;
  let latestValue: number | null = null;

  for (const [mKey, cp] of Object.entries(checkpoints)) {
    if (mKey <= upToMonth && cp && typeof cp[account] === 'number' && Number.isFinite(cp[account])) {
      if (latestMonth === null || mKey > latestMonth) {
        latestMonth = mKey;
        latestValue = cp[account] as number;
      }
    }
  }

  return latestMonth !== null && latestValue !== null
    ? { monthKey: latestMonth, value: latestValue }
    : null;
}

export function computeMonthlyLedger(state: LedgerState, monthKey: string): MonthlyLedgerSummary {
  const baseWallet = toFiniteNumber(state.initialBalance.wallet);
  const baseMbank = toFiniteNumber(state.initialBalance.mbank);

  const walletCp = findLatestCheckpoint(state.monthlyCheckpoints, 'wallet', monthKey);
  const mbankCp = findLatestCheckpoint(state.monthlyCheckpoints, 'mbank', monthKey);

  const openingBalance: AccountBalance = {
    wallet: walletCp ? walletCp.value : baseWallet,
    mbank: mbankCp ? mbankCp.value : baseMbank,
  };

  // Akumulasi murni dari initialBalance + seluruh mutasi sebelum monthKey (tanpa checkpoint)
  const carryOverBalance: AccountBalance = {
    wallet: baseWallet,
    mbank: baseMbank,
  };

  // Hitung juga saldo awal otomatis tanpa checkpoint bulan ini (untuk referensi di UI Rekap)
  const prevWalletCp = findLatestCheckpoint(
    state.monthlyCheckpoints,
    'wallet',
    shiftMonthKey(monthKey, -1)
  );
  const prevMbankCp = findLatestCheckpoint(
    state.monthlyCheckpoints,
    'mbank',
    shiftMonthKey(monthKey, -1)
  );
  const autoOpeningBalance: AccountBalance = {
    wallet: prevWalletCp ? prevWalletCp.value : baseWallet,
    mbank: prevMbankCp ? prevMbankCp.value : baseMbank,
  };

  const monthTransactions: Transaction[] = [];

  for (const tx of state.transactions) {
    if (!isValidDateISO(tx.date) || !Number.isFinite(tx.amount)) continue;

    const txMonth = tx.date.slice(0, 7);
    if (txMonth < monthKey) {
      const delta = getTransactionDelta(tx);
      carryOverBalance.wallet += delta.wallet;
      carryOverBalance.mbank += delta.mbank;

      if (walletCp) {
        if (txMonth >= walletCp.monthKey) openingBalance.wallet += delta.wallet;
      } else {
        openingBalance.wallet += delta.wallet;
      }
      if (mbankCp) {
        if (txMonth >= mbankCp.monthKey) openingBalance.mbank += delta.mbank;
      } else {
        openingBalance.mbank += delta.mbank;
      }

      if (prevWalletCp) {
        if (txMonth >= prevWalletCp.monthKey) autoOpeningBalance.wallet += delta.wallet;
      } else {
        autoOpeningBalance.wallet += delta.wallet;
      }
      if (prevMbankCp) {
        if (txMonth >= prevMbankCp.monthKey) autoOpeningBalance.mbank += delta.mbank;
      } else {
        autoOpeningBalance.mbank += delta.mbank;
      }
    } else if (txMonth === monthKey) {
      monthTransactions.push(tx);
    }
  }

  monthTransactions.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt - a.createdAt;
  });

  const closingBalance: AccountBalance = {
    wallet: openingBalance.wallet,
    mbank: openingBalance.mbank,
  };

  let totalIncome = 0;
  let totalExpense = 0;
  let totalWithdrawal = 0;
  let totalAdjustment = 0;

  for (const tx of monthTransactions) {
    const delta = getTransactionDelta(tx);
    closingBalance.wallet += delta.wallet;
    closingBalance.mbank += delta.mbank;

    const amt = toFiniteNumber(tx.amount);
    if (tx.type === 'income') totalIncome += Math.abs(amt);
    else if (tx.type === 'expense') totalExpense += Math.abs(amt);
    else if (tx.type === 'withdrawal') totalWithdrawal += Math.abs(amt);
    else if (tx.type === 'adjustment') totalAdjustment += amt;
  }

  return {
    openingBalance,
    closingBalance,
    carryOverBalance,
    autoOpeningBalance,
    hasCheckpoint: {
      wallet: walletCp?.monthKey === monthKey,
      mbank: mbankCp?.monthKey === monthKey,
    },
    monthTransactions,
    totalIncome,
    totalExpense,
    totalWithdrawal,
    totalAdjustment,
  };
}
