import { getCategoryMeta, USER_EXPENSE_CATEGORIES } from '../constants/categories';
import type { ExpenseCategoryCode, Transaction } from '../types/finance';
import { getCurrentMonthKey } from './ledger';

export const MONTHLY_PLAN_STORAGE_KEY = 'monthly_plan_v1';

export type PlanItemKind = 'tetap' | 'variabel' | 'tabungan';

export interface PlanItem {
  id: string;
  nama: string;
  nominal: number;
  kategori: ExpenseCategoryCode;
  jenis: PlanItemKind;
  linkedTargetId?: string;
}

export interface PaidEntry {
  paid: boolean;
  transactionId?: string;
}

export interface MonthlyPlanState {
  monthlyIncomeByMonth: Record<string, number>;
  planItems: PlanItem[];
  paidStatusByMonth: Record<string, Record<string, PaidEntry>>;
}

export const EMPTY_MONTHLY_PLAN: MonthlyPlanState = {
  monthlyIncomeByMonth: {},
  planItems: [],
  paidStatusByMonth: {},
};

const VALID_KINDS = new Set<PlanItemKind>(['tetap', 'variabel', 'tabungan']);
const VALID_CATEGORIES = new Set<ExpenseCategoryCode>([
  'Kns',
  'Trs',
  'Prb',
  'Rmh',
  'Tgh',
  'Top',
  'Kes',
  'Tab',
]);
const MONTH_KEY_RE = /^\d{4}-\d{2}$/;

export function generatePlanItemId(): string {
  return `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function sanitizeMonthlyPlan(raw: unknown): MonthlyPlanState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      monthlyIncomeByMonth: {},
      planItems: [],
      paidStatusByMonth: {},
    };
  }
  const r = raw as Record<string, unknown>;

  const monthlyIncomeByMonth: Record<string, number> = {};
  if (
    r.monthlyIncomeByMonth &&
    typeof r.monthlyIncomeByMonth === 'object' &&
    !Array.isArray(r.monthlyIncomeByMonth)
  ) {
    for (const [mKey, val] of Object.entries(r.monthlyIncomeByMonth as Record<string, unknown>)) {
      if (!MONTH_KEY_RE.test(mKey)) continue;
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        monthlyIncomeByMonth[mKey] = Math.round(val);
      }
    }
  }

  const planItems: PlanItem[] = [];
  const seenIds = new Set<string>();
  if (Array.isArray(r.planItems)) {
    for (const item of r.planItems) {
      if (!item || typeof item !== 'object') continue;
      const it = item as Record<string, unknown>;
      if (typeof it.id !== 'string' || !it.id.trim() || seenIds.has(it.id)) continue;
      if (typeof it.nama !== 'string' || !it.nama.trim()) continue;
      const nominal =
        typeof it.nominal === 'number' && Number.isFinite(it.nominal) && it.nominal > 0
          ? Math.round(it.nominal)
          : 0;
      if (nominal <= 0) continue;

      const jenis: PlanItemKind =
        typeof it.jenis === 'string' && VALID_KINDS.has(it.jenis as PlanItemKind)
          ? (it.jenis as PlanItemKind)
          : 'variabel';

      const kategori: ExpenseCategoryCode =
        jenis === 'tabungan'
          ? 'Tab'
          : typeof it.kategori === 'string' &&
              VALID_CATEGORIES.has(it.kategori as ExpenseCategoryCode)
            ? (it.kategori as ExpenseCategoryCode)
            : jenis === 'tetap'
              ? 'Tgh'
              : 'Kns';

      const linkedTargetId =
        typeof it.linkedTargetId === 'string' && it.linkedTargetId.trim()
          ? it.linkedTargetId.trim()
          : undefined;

      seenIds.add(it.id);
      planItems.push({
        id: it.id,
        nama: it.nama.trim(),
        nominal,
        kategori,
        jenis,
        ...(linkedTargetId ? { linkedTargetId } : {}),
      });
    }
  }

  const paidStatusByMonth: Record<string, Record<string, PaidEntry>> = {};
  if (
    r.paidStatusByMonth &&
    typeof r.paidStatusByMonth === 'object' &&
    !Array.isArray(r.paidStatusByMonth)
  ) {
    for (const [mKey, mapVal] of Object.entries(
      r.paidStatusByMonth as Record<string, unknown>
    )) {
      if (!MONTH_KEY_RE.test(mKey) || !mapVal || typeof mapVal !== 'object') continue;
      const monthEntries: Record<string, PaidEntry> = {};
      for (const [itemId, entry] of Object.entries(mapVal as Record<string, unknown>)) {
        if (!itemId || !entry || typeof entry !== 'object') continue;
        const e = entry as Record<string, unknown>;
        if (typeof e.paid !== 'boolean') continue;
        monthEntries[itemId] = {
          paid: e.paid,
          ...(typeof e.transactionId === 'string' && e.transactionId.trim()
            ? { transactionId: e.transactionId.trim() }
            : {}),
        };
      }
      if (Object.keys(monthEntries).length > 0) {
        paidStatusByMonth[mKey] = monthEntries;
      }
    }
  }

  return {
    monthlyIncomeByMonth,
    planItems,
    paidStatusByMonth,
  };
}

export function loadMonthlyPlan(): MonthlyPlanState {
  try {
    const raw = localStorage.getItem(MONTHLY_PLAN_STORAGE_KEY);
    if (!raw) return EMPTY_MONTHLY_PLAN;
    return sanitizeMonthlyPlan(JSON.parse(raw));
  } catch {
    return EMPTY_MONTHLY_PLAN;
  }
}

export function saveMonthlyPlan(plan: MonthlyPlanState): void {
  try {
    localStorage.setItem(MONTHLY_PLAN_STORAGE_KEY, JSON.stringify(plan));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Mengambil Dana / Gaji untuk monthKey.
 * Fallback ke bulan sebelumnya terdekat jika monthKey belum diisi.
 */
export function resolveMonthlyIncome(
  monthlyIncomeByMonth: Record<string, number>,
  monthKey: string
): { value: number; isFallback: boolean; fallbackMonth?: string } {
  if (
    typeof monthlyIncomeByMonth[monthKey] === 'number' &&
    Number.isFinite(monthlyIncomeByMonth[monthKey])
  ) {
    return { value: monthlyIncomeByMonth[monthKey], isFallback: false };
  }
  const prevKeys = Object.keys(monthlyIncomeByMonth)
    .filter((k) => k < monthKey && Number.isFinite(monthlyIncomeByMonth[k]))
    .sort((a, b) => b.localeCompare(a));

  if (prevKeys.length > 0) {
    const latestPrev = prevKeys[0];
    return {
      value: monthlyIncomeByMonth[latestPrev],
      isFallback: true,
      fallbackMonth: latestPrev,
    };
  }
  return { value: 0, isFallback: false };
}

function roundToNiceStep(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const step = value >= 250_000 ? 25_000 : 10_000;
  return Math.max(step, Math.round(value / step) * step);
}

export interface CategoryRecommendation {
  code: ExpenseCategoryCode;
  label: string;
  jenis: 'tetap' | 'variabel';
  avgMonthly: number;
  suggested: number;
  cutPct: number;
}

export interface SavingsRecommendation {
  monthsAnalyzed: number;
  monthKeys: string[];
  totalHistoricalAvg: number;
  totalSuggested: number;
  potentialSavings: number;
  incomeAdaptiveApplied: boolean;
  items: CategoryRecommendation[];
}

/**
 * Analisis rekomendasi plotting hemat berbasis riwayat 1–3 bulan terakhir.
 * WAJIB mengecualikan Slh dan Tabungan.
 */
export function buildSavingsRecommendation(
  transactions: Transaction[],
  incomeForMonth: number,
  referenceMonth: string = getCurrentMonthKey()
): SavingsRecommendation | null {
  const byMonth = new Map<string, Map<ExpenseCategoryCode, number>>();

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    if (tx.category === 'Slh' || tx.category === 'Tab') continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tx.date)) continue;
    const mKey = tx.date.slice(0, 7);
    if (mKey > referenceMonth) continue;
    const code = (tx.category ?? 'Kns') as ExpenseCategoryCode;
    if (code === 'Slh' || code === 'Tab') continue;

    let catMap = byMonth.get(mKey);
    if (!catMap) {
      catMap = new Map();
      byMonth.set(mKey, catMap);
    }
    catMap.set(code, (catMap.get(code) ?? 0) + Math.abs(tx.amount));
  }

  const monthKeys = Array.from(byMonth.keys())
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 3);

  if (monthKeys.length === 0) return null;

  const monthsCount = monthKeys.length;
  const rows: CategoryRecommendation[] = [];
  let totalHistoricalAvg = 0;
  let fixedTotal = 0;
  let variableAvgTotal = 0;

  for (const cat of USER_EXPENSE_CATEGORIES) {
    let sum = 0;
    for (const mKey of monthKeys) {
      sum += byMonth.get(mKey)?.get(cat.code) ?? 0;
    }
    const avg = Math.round(sum / monthsCount);
    if (avg <= 0) continue;

    const isFixed = cat.code === 'Tgh';
    totalHistoricalAvg += avg;
    if (isFixed) {
      fixedTotal += avg;
      rows.push({
        code: cat.code,
        label: getCategoryMeta(cat.code).shortLabel,
        jenis: 'tetap',
        avgMonthly: avg,
        suggested: roundToNiceStep(avg),
        cutPct: 0,
      });
    } else {
      variableAvgTotal += avg;
      // Pemangkasan efisiensi standar 12% untuk pos variabel
      const stdSuggested = roundToNiceStep(avg * 0.88);
      const cutPct = avg > 0 ? Math.max(0, Math.round(((avg - stdSuggested) / avg) * 100)) : 0;
      rows.push({
        code: cat.code,
        label: getCategoryMeta(cat.code).shortLabel,
        jenis: 'variabel',
        avgMonthly: avg,
        suggested: stdSuggested,
        cutPct,
      });
    }
  }

  if (rows.length === 0 || totalHistoricalAvg <= 0) return null;

  // Mode Adaptif Gaji: jaga total saran <= ~90% gaji jika gaji diisi
  let incomeAdaptiveApplied = false;
  if (incomeForMonth > 0) {
    const targetCeiling = Math.round(incomeForMonth * 0.9);
    const stdTotal = rows.reduce((s, r) => s + r.suggested, 0);

    if (incomeForMonth < totalHistoricalAvg || stdTotal > targetCeiling) {
      const availableForVariable = Math.max(0, targetCeiling - fixedTotal);
      if (variableAvgTotal > 0 && availableForVariable < rows.filter((r) => r.jenis === 'variabel').reduce((s, r) => s + r.suggested, 0)) {
        incomeAdaptiveApplied = true;
        const variableRatio = Math.max(0.25, Math.min(0.9, availableForVariable / variableAvgTotal));

        for (const row of rows) {
          if (row.jenis === 'tetap') continue;
          // Pangkas proporsional (lebih terasa pada porsi besar)
          const shareBoost = row.avgMonthly / variableAvgTotal;
          const effectiveRatio = Math.max(0.2, variableRatio * (1 - shareBoost * 0.08));
          const nextSuggested = availableForVariable <= 0 ? 0 : roundToNiceStep(row.avgMonthly * effectiveRatio);
          row.suggested = Math.min(row.avgMonthly, nextSuggested);
          row.cutPct =
            row.avgMonthly > 0
              ? Math.max(0, Math.round(((row.avgMonthly - row.suggested) / row.avgMonthly) * 100))
              : 0;
        }
      }
    }
  }

  rows.sort((a, b) => {
    if (a.jenis !== b.jenis) return a.jenis === 'tetap' ? -1 : 1;
    return b.avgMonthly - a.avgMonthly;
  });

  const totalSuggested = rows.reduce((s, r) => s + r.suggested, 0);
  const potentialSavings = Math.max(0, totalHistoricalAvg - totalSuggested);

  return {
    monthsAnalyzed: monthsCount,
    monthKeys,
    totalHistoricalAvg,
    totalSuggested,
    potentialSavings,
    incomeAdaptiveApplied,
    items: rows,
  };
}
