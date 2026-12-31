import { USER_EXPENSE_CATEGORIES } from '../constants/categories';
import type {
  CategoryTrendSample,
  InsightSampleDataset,
  MonthlyFlowSample,
  SoftBudgetSample,
  TopMerchantSample,
} from '../data/insightSampleData';
import type { ExpenseCategoryCode, LedgerState } from '../types/finance';
import {
  computeMonthlyLedger,
  formatMonthLabel,
  getCurrentMonthKey,
  shiftMonthKey,
} from './ledger';

const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function getShortMonthName(monthKey: string): string {
  const m = Number(monthKey.slice(5, 7));
  return MONTH_SHORT_ID[m - 1] ?? monthKey;
}

export function formatShortMonthYear(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const idx = Number(m) - 1;
  return `${MONTH_SHORT_ID[idx] ?? m} ${y}`;
}

export function getDefaultInsightFocusMonth(state: LedgerState): string {
  let latest: string | null = null;
  for (const tx of state.transactions) {
    if (typeof tx.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(tx.date)) {
      const m = tx.date.slice(0, 7);
      if (latest === null || m > latest) latest = m;
    }
  }
  return latest ?? getCurrentMonthKey();
}

export interface RealInsightResult extends InsightSampleDataset {
  focusMonth: string;
  focusMonthLabel: string;
  prevMonthHasExpense: boolean;
  hasAnyTransactions: boolean;
  monthTxCount: number;
  tabunganCount: number;
  tabunganTotal: number;
}

export function buildRealInsightData(
  state: LedgerState,
  focusMonth: string
): RealInsightResult {
  const ledger = computeMonthlyLedger(state, focusMonth);
  const monthTxs = ledger.monthTransactions;
  const tabunganItems = monthTxs.filter(
    (tx) => tx.type === 'expense' && tx.category === 'Tab'
  );
  const tabunganTotal = tabunganItems.reduce((sum, tx) => sum + Math.abs(tx.amount), 0);
  const monthExpenses = monthTxs.filter(
    (tx) => tx.type === 'expense' && tx.category !== 'Slh' && tx.category !== 'Tab'
  );

  // Jendela carousel 12 bulan berakhir di bulan transaksi terbaru (stabil saat user tap bar)
  const latestDataMonth = getDefaultInsightFocusMonth(state);
  const carouselEndMonth = focusMonth > latestDataMonth ? focusMonth : latestDataMonth;
  const visibleMonths: string[] = [];
  for (let i = 11; i >= 0; i--) {
    visibleMonths.push(shiftMonthKey(carouselEndMonth, -i));
  }

  const monthlyFlows: MonthlyFlowSample[] = visibleMonths.map((mKey) => {
    const summary = computeMonthlyLedger(state, mKey);
    const expenseNonTab = summary.monthTransactions
      .filter((tx) => tx.type === 'expense' && tx.category !== 'Slh' && tx.category !== 'Tab')
      .reduce((sum, tx) => sum + Math.abs(tx.amount), 0);
    const net = summary.totalIncome - expenseNonTab;
    return {
      month: getShortMonthName(mKey),
      monthKey: mKey,
      income: summary.totalIncome,
      expense: expenseNonTab,
      net,
    };
  });

  // Hitung perubahan kategori vs bulan sebelumnya (dengan guard aman jika bulan lalu 0/kosong)
  const prevMonthKey = shiftMonthKey(focusMonth, -1);
  const prevLedger = computeMonthlyLedger(state, prevMonthKey);
  const prevMonthExpenses = prevLedger.monthTransactions.filter(
    (tx) => tx.type === 'expense' && tx.category !== 'Slh' && tx.category !== 'Tab'
  );
  const prevMonthHasExpense = prevMonthExpenses.length > 0;

  const currByCat = new Map<ExpenseCategoryCode, number>();
  const prevByCat = new Map<ExpenseCategoryCode, number>();

  for (const tx of monthExpenses) {
    const code = (tx.category ?? 'Kns') as ExpenseCategoryCode;
    currByCat.set(code, (currByCat.get(code) ?? 0) + Math.abs(tx.amount));
  }
  for (const tx of prevMonthExpenses) {
    const code = (tx.category ?? 'Kns') as ExpenseCategoryCode;
    prevByCat.set(code, (prevByCat.get(code) ?? 0) + Math.abs(tx.amount));
  }

  const risingCategories: CategoryTrendSample[] = USER_EXPENSE_CATEGORIES.map(
    (cat): CategoryTrendSample | null => {
      const curr = currByCat.get(cat.code) ?? 0;
      const prev = prevByCat.get(cat.code) ?? 0;
      if (prev === 0 && curr === 0) return null;
      if (prev === 0 && curr > 0) {
        return { code: cat.code, deltaPct: 0, isNew: true };
      }
      const deltaPct = Math.round(((curr - prev) / prev) * 100);
      if (deltaPct === 0) return null;
      return { code: cat.code, deltaPct, isNew: false };
    }
  )
    .filter((x): x is CategoryTrendSample => x !== null)
    .sort((a, b) => {
      if (Boolean(a.isNew) !== Boolean(b.isNew)) return a.isNew ? 1 : -1;
      return Math.abs(b.deltaPct) - Math.abs(a.deltaPct);
    })
    .slice(0, 4);

  // Top merchant pada focusMonth (expense selain Slh)
  const merchantMap = new Map<
    string,
    { name: string; category: ExpenseCategoryCode; count: number; total: number }
  >();
  for (const tx of monthExpenses) {
    const key = tx.title.trim().toLowerCase() || 'lainnya';
    const existing = merchantMap.get(key);
    const amt = Math.abs(tx.amount);
    if (existing) {
      existing.count += 1;
      existing.total += amt;
    } else {
      merchantMap.set(key, {
        name: tx.title.trim() || 'Lainnya',
        category: (tx.category ?? 'Kns') as ExpenseCategoryCode,
        count: 1,
        total: amt,
      });
    }
  }
  const topMerchants: TopMerchantSample[] = Array.from(merchantMap.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  // Pola Hari (Weekday vs Weekend) pada focusMonth
  let weekdayTotal = 0;
  let weekendTotal = 0;
  const weekdayDates = new Set<string>();
  const weekendDates = new Set<string>();

  for (const tx of monthExpenses) {
    const [y, m, d] = tx.date.split('-').map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    const amt = Math.abs(tx.amount);
    if (dow === 0 || dow === 6) {
      weekendTotal += amt;
      weekendDates.add(tx.date);
    } else {
      weekdayTotal += amt;
      weekdayDates.add(tx.date);
    }
  }

  const weekdayAvg = weekdayDates.size > 0 ? Math.round(weekdayTotal / weekdayDates.size) : 0;
  const weekendAvg = weekendDates.size > 0 ? Math.round(weekendTotal / weekendDates.size) : 0;

  // Budget Lunak per Kategori pada focusMonth
  const defaultBudgetMap: Record<ExpenseCategoryCode, number> = {
    Kns: 1_500_000,
    Trs: 700_000,
    Prb: 750_000,
    Rmh: 1_000_000,
    Tgh: 1_200_000,
    Top: 500_000,
    Kes: 400_000,
    Slh: 0,
    Tab: 0,
  };
  const softBudgets: SoftBudgetSample[] = USER_EXPENSE_CATEGORIES.map((cat) => ({
    code: cat.code,
    spent: currByCat.get(cat.code) ?? 0,
    budget: defaultBudgetMap[cat.code],
  }));

  // Mode Lanjutan: Audit Slh & Estimasi Runway (berbasis focusMonth)
  const slhItems = monthTxs.filter((tx) => tx.type === 'adjustment' || tx.category === 'Slh');
  const slhNet = slhItems.reduce((sum, tx) => sum + tx.amount, 0);
  const lastCheckDate = slhItems.length > 0 ? slhItems[0].date : '-';
  const totalLiquidBalance = ledger.closingBalance.wallet + ledger.closingBalance.mbank;

  const activeExpenseDays = weekdayDates.size + weekendDates.size;
  const totalRealExpense = monthExpenses.reduce((sum, tx) => sum + Math.abs(tx.amount), 0);
  const avgDailyExpense =
    activeExpenseDays > 0 ? Math.round(totalRealExpense / activeExpenseDays) : 0;
  const runwayDays =
    totalLiquidBalance > 0 && avgDailyExpense > 0
      ? Math.floor(totalLiquidBalance / avgDailyExpense)
      : 0;

  const focusMonthLabel = formatShortMonthYear(focusMonth);
  const periodLabel = `${getShortMonthName(visibleMonths[0])} – ${formatMonthLabel(focusMonth)}`;

  return {
    focusMonth,
    focusMonthLabel,
    periodLabel,
    prevMonthHasExpense,
    monthlyFlows,
    risingCategories,
    topMerchants,
    dayPattern: {
      weekdayTotal,
      weekendTotal,
      weekdayAvg,
      weekendAvg,
    },
    softBudgets,
    advanced: {
      slhCount: slhItems.length,
      slhNet,
      lastCheckDate,
      totalLiquidBalance,
      avgDailyExpense,
      runwayDays,
    },
    hasAnyTransactions: monthTxs.length > 0,
    monthTxCount: monthTxs.length,
    tabunganCount: tabunganItems.length,
    tabunganTotal,
  };
}
