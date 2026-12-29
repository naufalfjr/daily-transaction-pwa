import type { ExpenseCategoryCode } from '../types/finance';

export interface MonthlyFlowSample {
  month: string;
  monthKey?: string;
  income: number;
  expense: number;
  net: number;
}

export interface CategoryTrendSample {
  code: ExpenseCategoryCode;
  deltaPct: number; // positif = naik, negatif = turun
  isNew?: boolean; // true jika bulan sebelumnya 0/kosong
}

export interface TopMerchantSample {
  name: string;
  category: ExpenseCategoryCode;
  count: number;
  total: number;
}

export interface SoftBudgetSample {
  code: ExpenseCategoryCode;
  spent: number;
  budget: number;
}

export interface InsightSampleDataset {
  periodLabel: string;
  monthlyFlows: MonthlyFlowSample[];
  risingCategories: CategoryTrendSample[];
  topMerchants: TopMerchantSample[];
  dayPattern: {
    weekdayTotal: number;
    weekendTotal: number;
    weekdayAvg: number;
    weekendAvg: number;
  };
  softBudgets: SoftBudgetSample[];
  advanced: {
    slhCount: number;
    slhNet: number;
    lastCheckDate: string;
    totalLiquidBalance: number;
    avgDailyExpense: number;
    runwayDays: number;
  };
}

export const INSIGHT_SAMPLE_DATA: InsightSampleDataset = {
  periodLabel: 'Sep - Des 2026 (Dummy)',
  monthlyFlows: [
    { month: 'Sep', income: 8_200_000, expense: 5_450_000, net: 2_750_000 },
    { month: 'Okt', income: 8_500_000, expense: 6_120_000, net: 2_380_000 },
    { month: 'Nov', income: 8_200_000, expense: 6_480_000, net: 1_720_000 },
    { month: 'Des', income: 9_600_000, expense: 5_890_000, net: 3_710_000 },
  ],
  risingCategories: [
    { code: 'Kns', deltaPct: 14 },
    { code: 'Trs', deltaPct: 9 },
    { code: 'Tgh', deltaPct: -4 },
  ],
  topMerchants: [
    { name: 'Kopi Tuku', category: 'Kns', count: 11, total: 286_000 },
    { name: 'Pertamina', category: 'Trs', count: 6, total: 420_000 },
    { name: 'Indomaret', category: 'Rmh', count: 9, total: 515_000 },
    { name: 'PLN Prabayar', category: 'Tgh', count: 2, total: 600_000 },
    { name: 'GoPay Top-Up', category: 'Top', count: 4, total: 450_000 },
  ],
  dayPattern: {
    weekdayTotal: 3_810_000,
    weekendTotal: 2_080_000,
    weekdayAvg: 173_000,
    weekendAvg: 260_000,
  },
  softBudgets: [
    { code: 'Kns', spent: 1_650_000, budget: 1_800_000 }, // mendekati
    { code: 'Trs', spent: 780_000, budget: 700_000 }, // lewat
    { code: 'Rmh', spent: 920_000, budget: 1_200_000 }, // aman
    { code: 'Tgh', spent: 1_150_000, budget: 1_200_000 }, // mendekati
    { code: 'Prb', spent: 420_000, budget: 750_000 }, // aman
    { code: 'Top', spent: 450_000, budget: 500_000 }, // mendekati
    { code: 'Kes', spent: 180_000, budget: 400_000 }, // aman
  ],
  advanced: {
    slhCount: 3,
    slhNet: -18_500,
    lastCheckDate: '30 Nov 2026',
    totalLiquidBalance: 14_850_000,
    avgDailyExpense: 196_000,
    runwayDays: 75,
  },
};
