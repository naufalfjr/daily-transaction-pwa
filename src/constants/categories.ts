import type { ExpenseCategoryCode } from '../types/finance';

export interface CategoryMeta {
  code: ExpenseCategoryCode;
  label: string;
  shortLabel: string;
  isSystem?: boolean;
}

export interface CategoryColorToken {
  softBg: string;
  softText: string;
  solidBg: string;
  solidText: string;
  barColor: string;
}

export const CATEGORY_COLORS: Record<ExpenseCategoryCode, CategoryColorToken> = {
  Kns: {
    softBg: '#DDF1EB',
    softText: '#0C4746',
    solidBg: '#0E7C7B',
    solidText: '#FFFFFF',
    barColor: '#0E7C7B',
  },
  Trs: {
    softBg: '#DCEBF2',
    softText: '#164258',
    solidBg: '#236B8E',
    solidText: '#FFFFFF',
    barColor: '#236B8E',
  },
  Tgh: {
    softBg: '#F8E0DC',
    softText: '#6B241C',
    solidBg: '#C45246',
    solidText: '#FFFFFF',
    barColor: '#C45246',
  },
  Rmh: {
    softBg: '#E3ECE6',
    softText: '#224132',
    solidBg: '#3F6F58',
    solidText: '#FFFFFF',
    barColor: '#3F6F58',
  },
  Prb: {
    softBg: '#F6E6D2',
    softText: '#5C2F0F',
    solidBg: '#C96A2B',
    solidText: '#FFFFFF',
    barColor: '#C96A2B',
  },
  Top: {
    softBg: '#E7E2F4',
    softText: '#312657',
    solidBg: '#5E4B9E',
    solidText: '#FFFFFF',
    barColor: '#5E4B9E',
  },
  Kes: {
    softBg: '#F5DCE3',
    softText: '#591B28',
    solidBg: '#A63A50',
    solidText: '#FFFFFF',
    barColor: '#A63A50',
  },
  Slh: {
    softBg: '#EAE7DF',
    softText: '#2E2D2A',
    solidBg: '#5A5852',
    solidText: '#FFFFFF',
    barColor: '#5A5852',
  },
  Tab: {
    softBg: '#ECFDF3',
    softText: '#005C47',
    solidBg: '#005C47',
    solidText: '#FFFFFF',
    barColor: '#005C47',
  },
};

export const EXPENSE_CATEGORIES: CategoryMeta[] = [
  { code: 'Kns', label: 'Konsumsi', shortLabel: 'Konsumsi' },
  { code: 'Trs', label: 'Transport', shortLabel: 'Transport' },
  { code: 'Prb', label: 'Belanja Pribadi', shortLabel: 'Pribadi' },
  { code: 'Rmh', label: 'Kebutuhan Rumah', shortLabel: 'Rumah' },
  { code: 'Tgh', label: 'Tagihan/Utilitas', shortLabel: 'Tagihan' },
  { code: 'Top', label: 'Top-Up E-Wallet', shortLabel: 'Top-Up' },
  { code: 'Kes', label: 'Kesehatan', shortLabel: 'Kesehatan' },
  { code: 'Slh', label: 'Selisih Kas', shortLabel: 'Selisih', isSystem: true },
  { code: 'Tab', label: 'Tabungan', shortLabel: 'Tabungan', isSystem: true },
];

export const USER_EXPENSE_CATEGORIES = EXPENSE_CATEGORIES.filter((c) => !c.isSystem);

export function getCategoryMeta(code?: ExpenseCategoryCode): CategoryMeta {
  return (
    EXPENSE_CATEGORIES.find((c) => c.code === code) ?? {
      code: 'Kns',
      label: 'Konsumsi',
      shortLabel: 'Kns',
    }
  );
}

export function getCategoryColor(code?: ExpenseCategoryCode): CategoryColorToken {
  return CATEGORY_COLORS[code ?? 'Kns'] ?? CATEGORY_COLORS.Kns;
}
