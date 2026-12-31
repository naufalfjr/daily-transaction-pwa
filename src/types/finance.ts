export type AccountType = 'wallet' | 'mbank';

export type TransactionType = 'expense' | 'income' | 'withdrawal' | 'adjustment';

export type IncomeTag = 'Gaji' | 'Lainnya';

export type ExpenseCategoryCode =
  | 'Kns'
  | 'Trs'
  | 'Prb'
  | 'Rmh'
  | 'Tgh'
  | 'Top'
  | 'Kes'
  | 'Slh'
  | 'Tab';

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  title: string;
  amount: number; // positive for expense/income/withdrawal; signed for adjustment
  account?: AccountType;
  category?: ExpenseCategoryCode;
  incomeTag?: IncomeTag;
  linkedTargetId?: string;
  isLocked: boolean;
  createdAt: number;
}

export interface InitialBalance {
  wallet: number;
  mbank: number;
}

export interface MonthlyCheckpoint {
  wallet?: number;
  mbank?: number;
}

export interface LedgerState {
  initialBalance: InitialBalance;
  transactions: Transaction[];
  monthlyCheckpoints?: Record<string, MonthlyCheckpoint>;
}

export interface AccountBalance {
  wallet: number;
  mbank: number;
}
