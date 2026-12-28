import { getCategoryMeta } from '../constants/categories';
import type { Transaction } from '../types/finance';
import { formatNumber, getTodayISO } from './ledger';

export function isPastDate(dateStr: string, todayKey: string = getTodayISO()): boolean {
  return dateStr < todayKey;
}

export function isEffectivelyLocked(
  tx: Transaction,
  manualUnlockedDates: Record<string, boolean>,
  todayKey: string = getTodayISO()
): boolean {
  if (tx.isLocked) return true;
  if (isPastDate(tx.date, todayKey) && !manualUnlockedDates[tx.date]) return true;
  return false;
}

export function isDateEffectivelyLocked(
  date: string,
  items: Transaction[],
  manualUnlockedDates: Record<string, boolean>,
  todayKey: string = getTodayISO()
): boolean {
  if (items.length === 0) return false;
  if (items.every((t) => t.isLocked)) return true;
  if (isPastDate(date, todayKey) && !manualUnlockedDates[date]) return true;
  return false;
}

export function matchesTransactionQuery(tx: Transaction, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const parts: string[] = [tx.title.toLowerCase()];

  if (tx.type === 'expense') {
    const meta = getCategoryMeta(tx.category);
    parts.push(meta.code.toLowerCase(), meta.shortLabel.toLowerCase(), meta.label.toLowerCase());
  } else if (tx.type === 'income') {
    parts.push('masuk', 'pemasukan', 'income', (tx.incomeTag ?? 'lainnya').toLowerCase());
  } else if (tx.type === 'withdrawal') {
    parts.push('tarik tunai', 'withdrawal', 'transfer', 'mbank', 'wallet');
  } else if (tx.type === 'adjustment') {
    parts.push('slh', 'selisih', 'koreksi', 'adjustment');
  }

  if (tx.type !== 'withdrawal') {
    parts.push(tx.account === 'mbank' ? 'mbank' : 'wallet');
    if (tx.account === 'wallet') parts.push('cash', 'tunai');
  }

  const absAmt = Math.abs(tx.amount);
  parts.push(String(absAmt), formatNumber(absAmt).toLowerCase());

  const queryDigits = q.replace(/\D/g, '');
  if (queryDigits && String(absAmt).includes(queryDigits)) {
    return true;
  }

  return parts.some((p) => p.includes(q));
}
