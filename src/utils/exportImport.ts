import { getCategoryMeta } from '../constants/categories';
import type {
  AccountBalance,
  ExpenseCategoryCode,
  LedgerState,
  MonthlyCheckpoint,
  Transaction,
} from '../types/finance';
import { formatMonthLabel } from './ledger';
import { sanitizeMonthlyPlan, type MonthlyPlanState } from './monthlyPlan';
import { sanitizePresets, type TransactionPreset } from './presets';
import { sanitizeShoppingList, type ShoppingItem } from './shoppingList';
import { sanitizeSinkingFunds, type SinkingFund } from './sinkingFunds';

function escapeCSV(val: string | number): string {
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getTypeLabel(tx: Transaction): string {
  switch (tx.type) {
    case 'expense':
      return 'Pengeluaran';
    case 'income':
      return 'Pemasukan';
    case 'withdrawal':
      return 'Tarik Tunai';
    case 'adjustment':
      return 'Selisih Kas';
  }
}

function getCategoryLabel(tx: Transaction): string {
  if (tx.type === 'expense' || tx.type === 'adjustment') {
    const meta = getCategoryMeta(tx.category);
    return `${meta.label} (${meta.shortLabel})`;
  }
  if (tx.type === 'income') {
    return tx.incomeTag ?? 'Lainnya';
  }
  return 'Transfer Akun';
}

function getAccountLabel(tx: Transaction): string {
  if (tx.type === 'withdrawal') return 'MBank -> Wallet';
  if (tx.type === 'adjustment') return 'Wallet';
  return tx.account === 'mbank' ? 'MBank' : 'Wallet';
}

function getInOut(tx: Transaction): { masuk: number; keluar: number } {
  if (tx.type === 'income') return { masuk: Math.abs(tx.amount), keluar: 0 };
  if (tx.type === 'expense') return { masuk: 0, keluar: Math.abs(tx.amount) };
  if (tx.type === 'withdrawal') {
    return { masuk: Math.abs(tx.amount), keluar: Math.abs(tx.amount) };
  }
  if (tx.amount >= 0) return { masuk: tx.amount, keluar: 0 };
  return { masuk: 0, keluar: Math.abs(tx.amount) };
}

export function buildMonthlyCSV(
  monthKey: string,
  transactions: Transaction[],
  opening: AccountBalance,
  closing: AccountBalance
): string {
  const header = ['Tanggal', 'Tipe', 'Item', 'Kategori', 'Akun', 'Masuk', 'Keluar', 'Status'];
  const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  let totalMasuk = 0;
  let totalKeluar = 0;

  const rows = sorted.map((tx) => {
    const { masuk, keluar } = getInOut(tx);
    totalMasuk += masuk;
    totalKeluar += keluar;
    return [
      tx.date,
      getTypeLabel(tx),
      tx.title,
      getCategoryLabel(tx),
      getAccountLabel(tx),
      masuk,
      keluar,
      tx.isLocked ? 'Terkunci' : 'Terbuka',
    ]
      .map(escapeCSV)
      .join(',');
  });

  const summaryRows = [
    '',
    ['RINGKASAN SALDO', formatMonthLabel(monthKey), '', '', '', '', '', ''].map(escapeCSV).join(','),
    ['Saldo Awal Wallet', '', '', '', 'Wallet', opening.wallet, '', ''].map(escapeCSV).join(','),
    ['Saldo Awal MBank', '', '', '', 'MBank', opening.mbank, '', ''].map(escapeCSV).join(','),
    ['Total Mutasi Bulan Ini', '', '', '', '', totalMasuk, totalKeluar, ''].map(escapeCSV).join(','),
    ['Saldo Akhir Wallet', '', '', '', 'Wallet', closing.wallet, '', ''].map(escapeCSV).join(','),
    ['Saldo Akhir MBank', '', '', '', 'MBank', closing.mbank, '', ''].map(escapeCSV).join(','),
  ];

  return [header.join(','), ...rows, ...summaryRows].join('\n');
}

export async function shareOrDownloadFile(
  content: string,
  filename: string,
  mimeType: string
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = new Blob([content], { type: mimeType });
  const file = new File([blob], filename, { type: mimeType });

  if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: filename,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to anchor download if share failed for another reason
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}

function getLocalTimestampParts(now: Date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const hh = pad(now.getHours());
  const mm = pad(now.getMinutes());
  const ss = pad(now.getSeconds());

  const offsetMin = -now.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absMin = Math.abs(offsetMin);
  const offH = pad(Math.floor(absMin / 60));
  const offM = pad(absMin % 60);
  const utcOffset = `UTC${sign}${offH}:${offM}`;
  const fileOffset = `UTC${sign}${offH}${offM !== '00' ? offM : ''}`;

  let timeZone: string;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || utcOffset;
  } catch {
    timeZone = utcOffset;
  }

  return {
    iso: now.toISOString(),
    localReadable: `${y}-${m}-${d} ${hh}:${mm}:${ss} ${utcOffset}`,
    fileStamp: `${y}${m}${d}-${hh}${mm}${ss}-${fileOffset}`,
    timeZone,
  };
}

export function buildBackupJSONFilename(now: Date = new Date()): string {
  const { fileStamp } = getLocalTimestampParts(now);
  return `backup-kas-harian-${fileStamp}.json`;
}

export function serializeBackupJSON(
  state: LedgerState,
  now: Date = new Date(),
  presets?: TransactionPreset[],
  sinkingFunds?: SinkingFund[],
  monthlyPlan?: MonthlyPlanState,
  shoppingList?: ShoppingItem[]
): string {
  const ts = getLocalTimestampParts(now);
  const payload: Record<string, unknown> = {
    version: 1,
    exportedAt: ts.iso,
    exportedAtLocal: ts.localReadable,
    timeZone: ts.timeZone,
    initialBalance: state.initialBalance,
    transactions: state.transactions,
  };
  if (state.monthlyCheckpoints && Object.keys(state.monthlyCheckpoints).length > 0) {
    payload.monthlyCheckpoints = state.monthlyCheckpoints;
  }
  if (presets && presets.length > 0) {
    payload.presets = presets;
  }
  if (sinkingFunds && sinkingFunds.length > 0) {
    payload.sinkingFunds = sinkingFunds;
  }
  if (
    monthlyPlan &&
    (monthlyPlan.planItems.length > 0 ||
      Object.keys(monthlyPlan.monthlyIncomeByMonth).length > 0 ||
      Object.keys(monthlyPlan.paidStatusByMonth).length > 0)
  ) {
    payload.monthlyPlan = monthlyPlan;
  }
  if (shoppingList && shoppingList.length > 0) {
    payload.shoppingList = shoppingList;
  }
  return JSON.stringify(payload, null, 2);
}

export function parseBackupShoppingList(rawText: string): ShoppingItem[] | undefined {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.shoppingList)) {
      return undefined;
    }
    return sanitizeShoppingList(parsed.shoppingList);
  } catch {
    return undefined;
  }
}

export function parseBackupMonthlyPlan(rawText: string): MonthlyPlanState | undefined {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || !parsed.monthlyPlan || typeof parsed.monthlyPlan !== 'object') {
      return undefined;
    }
    return sanitizeMonthlyPlan(parsed.monthlyPlan);
  } catch {
    return undefined;
  }
}

export function parseBackupPresets(rawText: string): TransactionPreset[] | undefined {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.presets)) {
      return undefined;
    }
    return sanitizePresets(parsed.presets);
  } catch {
    return undefined;
  }
}

export function parseBackupSinkingFunds(rawText: string): SinkingFund[] | undefined {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.sinkingFunds)) {
      return undefined;
    }
    return sanitizeSinkingFunds(parsed.sinkingFunds);
  } catch {
    return undefined;
  }
}

const VALID_CATEGORIES = new Set<ExpenseCategoryCode>([
  'Kns',
  'Trs',
  'Prb',
  'Rmh',
  'Tgh',
  'Top',
  'Kes',
  'Slh',
  'Tab',
]);

function normalizeCategory(raw: unknown): ExpenseCategoryCode | undefined {
  if (typeof raw !== 'string') return undefined;
  if (VALID_CATEGORIES.has(raw as ExpenseCategoryCode)) {
    return raw as ExpenseCategoryCode;
  }
  return undefined;
}

function parseMonthlyCheckpoints(raw: unknown): Record<string, MonthlyCheckpoint> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const result: Record<string, MonthlyCheckpoint> = {};
  for (const [monthKey, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}$/.test(monthKey) || !val || typeof val !== 'object') continue;
    const entry = val as Record<string, unknown>;
    const cp: MonthlyCheckpoint = {};
    if (typeof entry.wallet === 'number' && Number.isFinite(entry.wallet)) {
      cp.wallet = entry.wallet;
    }
    if (typeof entry.mbank === 'number' && Number.isFinite(entry.mbank)) {
      cp.mbank = entry.mbank;
    }
    if (cp.wallet !== undefined || cp.mbank !== undefined) {
      result[monthKey] = cp;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export function parseBackupJSON(rawText: string): LedgerState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('File bukan format JSON yang valid.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Struktur backup JSON tidak dikenali.');
  }

  const record = parsed as Record<string, unknown>;
  const ib = record.initialBalance as Record<string, unknown> | undefined;
  const txs = record.transactions;

  if (
    !ib ||
    typeof ib.wallet !== 'number' ||
    typeof ib.mbank !== 'number' ||
    !Array.isArray(txs)
  ) {
    throw new Error('Data saldo awal atau daftar transaksi tidak lengkap.');
  }

  const validTypes = new Set(['expense', 'income', 'withdrawal', 'adjustment']);
  const sanitizedTxs: Transaction[] = txs.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Transaksi ke-${idx + 1} tidak valid.`);
    }
    const t = item as Record<string, unknown>;
    if (
      typeof t.id !== 'string' ||
      typeof t.date !== 'string' ||
      typeof t.type !== 'string' ||
      !validTypes.has(t.type) ||
      typeof t.title !== 'string' ||
      typeof t.amount !== 'number'
    ) {
      throw new Error(`Data transaksi ke-${idx + 1} rusak atau tidak lengkap.`);
    }

    return {
      id: t.id,
      date: t.date,
      type: t.type as Transaction['type'],
      title: t.title,
      amount: t.amount,
      account: t.account === 'mbank' || t.account === 'wallet' ? t.account : undefined,
      category: normalizeCategory(t.category),
      incomeTag: t.incomeTag === 'Gaji' || t.incomeTag === 'Lainnya' ? t.incomeTag : undefined,
      ...(typeof t.linkedTargetId === 'string' && t.linkedTargetId.trim()
        ? { linkedTargetId: t.linkedTargetId.trim() }
        : {}),
      isLocked: Boolean(t.isLocked),
      createdAt: typeof t.createdAt === 'number' ? t.createdAt : Date.now(),
    };
  });

  const monthlyCheckpoints = parseMonthlyCheckpoints(record.monthlyCheckpoints);

  return {
    initialBalance: {
      wallet: ib.wallet,
      mbank: ib.mbank,
    },
    transactions: sanitizedTxs,
    ...(monthlyCheckpoints ? { monthlyCheckpoints } : {}),
  };
}
