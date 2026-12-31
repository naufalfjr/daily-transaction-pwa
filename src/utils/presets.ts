import type {
  AccountType,
  ExpenseCategoryCode,
  IncomeTag,
  Transaction,
} from '../types/finance';

export const PRESETS_STORAGE_KEY = 'tx_presets_v1';

export interface TransactionPreset {
  id: string;
  title: string;
  amount?: number; // Opsional: jika kosong, user tinggal ketik nominal saat dipakai
  type: 'expense' | 'income';
  account: AccountType;
  category?: ExpenseCategoryCode;
  incomeTag?: IncomeTag;
}

const VALID_EXPENSE_CATEGORIES = new Set<ExpenseCategoryCode>([
  'Kns',
  'Trs',
  'Prb',
  'Rmh',
  'Tgh',
  'Top',
  'Kes',
]);

export function sanitizePresets(raw: unknown): TransactionPreset[] {
  if (!Array.isArray(raw)) return [];
  const result: TransactionPreset[] = [];
  const seenIds = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id.trim()) continue;
    if (seenIds.has(r.id)) continue;
    if (typeof r.title !== 'string' || !r.title.trim()) continue;
    if (r.type !== 'expense' && r.type !== 'income') continue;

    const account: AccountType = r.account === 'mbank' ? 'mbank' : 'wallet';
    const amount =
      typeof r.amount === 'number' && Number.isFinite(r.amount) && r.amount > 0
        ? Math.round(r.amount)
        : undefined;

    const category: ExpenseCategoryCode | undefined =
      r.type === 'expense'
        ? typeof r.category === 'string' &&
          VALID_EXPENSE_CATEGORIES.has(r.category as ExpenseCategoryCode)
          ? (r.category as ExpenseCategoryCode)
          : 'Kns'
        : undefined;

    const incomeTag: IncomeTag | undefined =
      r.type === 'income'
        ? r.incomeTag === 'Gaji'
          ? 'Gaji'
          : 'Lainnya'
        : undefined;

    seenIds.add(r.id);
    result.push({
      id: r.id,
      title: r.title.trim(),
      ...(amount !== undefined ? { amount } : {}),
      type: r.type,
      account,
      ...(category ? { category } : {}),
      ...(incomeTag ? { incomeTag } : {}),
    });
  }

  return result;
}

export function loadPresets(): TransactionPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    return sanitizePresets(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function savePresets(presets: TransactionPreset[]): void {
  try {
    localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota errors
  }
}

export function generatePresetId(): string {
  return `preset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function buildPresetsFromFrequent(
  transactions: Transaction[],
  limit = 5
): TransactionPreset[] {
  const map = new Map<
    string,
    {
      preset: Omit<TransactionPreset, 'id'>;
      count: number;
      latestCreatedAt: number;
    }
  >();

  for (const tx of transactions) {
    if (tx.type !== 'expense' && tx.type !== 'income') continue;
    if (tx.category === 'Slh') continue;
    const cleanTitle = tx.title.trim();
    const absAmt = Math.abs(tx.amount);
    if (!cleanTitle || absAmt <= 0) continue;

    const account: AccountType = tx.account === 'mbank' ? 'mbank' : 'wallet';
    const category: ExpenseCategoryCode | undefined =
      tx.type === 'expense'
        ? tx.category && VALID_EXPENSE_CATEGORIES.has(tx.category)
          ? tx.category
          : 'Kns'
        : undefined;
    const incomeTag: IncomeTag | undefined =
      tx.type === 'income' ? (tx.incomeTag === 'Gaji' ? 'Gaji' : 'Lainnya') : undefined;

    const key = `${tx.type}|${cleanTitle.toLowerCase()}|${absAmt}|${category ?? ''}|${incomeTag ?? ''}|${account}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      if (tx.createdAt > existing.latestCreatedAt) {
        existing.latestCreatedAt = tx.createdAt;
      }
    } else {
      map.set(key, {
        preset: {
          title: cleanTitle,
          amount: Math.round(absAmt),
          type: tx.type,
          account,
          ...(category ? { category } : {}),
          ...(incomeTag ? { incomeTag } : {}),
        },
        count: 1,
        latestCreatedAt: tx.createdAt,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || b.latestCreatedAt - a.latestCreatedAt)
    .slice(0, limit)
    .map((entry, idx) => ({
      id: `preset-freq-${Date.now()}-${idx}`,
      ...entry.preset,
    }));
}
