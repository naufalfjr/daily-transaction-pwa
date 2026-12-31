import type { Transaction } from '../types/finance';

export const SINKING_FUNDS_KEY = 'sinking_funds_v1';

export type FundPriority = 'tinggi' | 'sedang' | 'rendah';

export interface SinkingFund {
  id: string;
  nama: string;
  targetNominal: number;
  terkumpulNominal: number;
  catatan?: string;
  prioritas?: FundPriority;
  updatedAt: number;
}

const VALID_PRIORITIES = new Set<FundPriority>(['tinggi', 'sedang', 'rendah']);

export function sanitizeSinkingFunds(raw: unknown): SinkingFund[] {
  if (!Array.isArray(raw)) return [];
  const result: SinkingFund[] = [];
  const seenIds = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id.trim()) continue;
    if (seenIds.has(r.id)) continue;
    if (typeof r.nama !== 'string' || !r.nama.trim()) continue;

    const targetNominal =
      typeof r.targetNominal === 'number' &&
      Number.isFinite(r.targetNominal) &&
      r.targetNominal > 0
        ? Math.round(r.targetNominal)
        : 0;
    if (targetNominal <= 0) continue;

    const terkumpulNominal =
      typeof r.terkumpulNominal === 'number' &&
      Number.isFinite(r.terkumpulNominal) &&
      r.terkumpulNominal >= 0
        ? Math.round(r.terkumpulNominal)
        : 0;

    const catatan =
      typeof r.catatan === 'string' && r.catatan.trim() ? r.catatan.trim() : undefined;
    const prioritas =
      typeof r.prioritas === 'string' && VALID_PRIORITIES.has(r.prioritas as FundPriority)
        ? (r.prioritas as FundPriority)
        : undefined;
    const updatedAt =
      typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt)
        ? r.updatedAt
        : Date.now();

    seenIds.add(r.id);
    result.push({
      id: r.id,
      nama: r.nama.trim(),
      targetNominal,
      terkumpulNominal,
      ...(catatan ? { catatan } : {}),
      ...(prioritas ? { prioritas } : {}),
      updatedAt,
    });
  }

  return result;
}

export function loadSinkingFunds(): SinkingFund[] {
  try {
    const raw = localStorage.getItem(SINKING_FUNDS_KEY);
    if (!raw) return [];
    return sanitizeSinkingFunds(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveSinkingFunds(items: SinkingFund[]): void {
  try {
    localStorage.setItem(SINKING_FUNDS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function generateSinkingFundId(): string {
  return `fund-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Rata-rata Arus Bersih positif historis per bulan (mengecualikan Slh).
 * Mengembalikan null bila belum ada bulan dengan arus bersih positif.
 */
export function computeAvgPositiveNetFlow(transactions: Transaction[]): number | null {
  const byMonth = new Map<string, { income: number; expense: number }>();

  for (const tx of transactions) {
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
    if (tx.category === 'Slh' || tx.category === 'Tab') continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tx.date)) continue;
    const monthKey = tx.date.slice(0, 7);
    const entry = byMonth.get(monthKey) ?? { income: 0, expense: 0 };
    if (tx.type === 'income') entry.income += Math.abs(tx.amount);
    else entry.expense += Math.abs(tx.amount);
    byMonth.set(monthKey, entry);
  }

  const positives: number[] = [];
  for (const { income, expense } of byMonth.values()) {
    const net = income - expense;
    if (net > 0) positives.push(net);
  }

  if (positives.length === 0) return null;
  const sum = positives.reduce((a, b) => a + b, 0);
  return Math.round(sum / positives.length);
}
