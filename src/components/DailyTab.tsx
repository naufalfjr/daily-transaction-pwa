import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutList,
  Lock,
  Plus,
  Search,
  Table2,
  Unlock,
  X,
} from 'lucide-react';
import { getCategoryColor, getCategoryMeta } from '../constants/categories';
import type { Transaction } from '../types/finance';
import {
  computeMonthlyLedger,
  formatCompactIDR,
  formatDateHeader,
  formatIDR,
  formatMonthLabel,
  formatNumber,
  getCurrentMonthKey,
  getTodayISO,
  shiftMonthKey,
} from '../utils/ledger';
import type { MonthlyPlanState } from '../utils/monthlyPlan';
import {
  isDateEffectivelyLocked,
  isEffectivelyLocked,
  matchesTransactionQuery,
} from '../utils/uiHelpers';
import type { ExpenseCategoryCode, LedgerState } from '../types/finance';
import { ArchiveFeedView } from './ArchiveFeedView';
import { BalanceCards } from './BalanceCards';
import { CategoryIcon } from './CategoryIcon';
import { SwipeableTxRow } from './SwipeableTxRow';

const DAILY_BUDGET_MODE_KEY = 'kas_harian_budget_mode_v1';
type DailyBudgetMode = 'dynamic' | 'flat';

function loadDailyBudgetMode(): DailyBudgetMode {
  try {
    return localStorage.getItem(DAILY_BUDGET_MODE_KEY) === 'flat' ? 'flat' : 'dynamic';
  } catch {
    return 'dynamic';
  }
}

interface DailyTabProps {
  state: LedgerState;
  monthlyPlan?: MonthlyPlanState;
  selectedMonth: string;
  manualUnlockedDates: Record<string, boolean>;
  onChangeMonth: (monthKey: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onDuplicateTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onToggleTxLock: (id: string) => void;
  onToggleDateLock: (date: string, locked: boolean) => void;
  onOpenAdd: () => void;
  onOpenCekAct: () => void;
  onOpenCheckpoint: () => void;
}

type ViewMode = 'feed' | 'table';

interface DateGroup {
  date: string;
  items: Transaction[];
  allLocked: boolean;
  totalExpense: number;
}

const SHORT_MONTH_NAMES = [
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

function formatShortMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const idx = Number(mStr) - 1;
  return `${SHORT_MONTH_NAMES[idx] ?? mStr} ${yStr}`;
}

function renderAccountChip(tx: Transaction) {
  if (tx.type === 'withdrawal') {
    return (
      <span className="px-1.5 py-0.5 rounded-md bg-[#008C8D]/12 text-[#005C47] text-[10px] font-semibold leading-none whitespace-nowrap shrink-0">
        MBank → Wallet
      </span>
    );
  }
  if (tx.account === 'mbank') {
    return (
      <span className="px-1.5 py-0.5 rounded-md bg-[#005C47]/10 text-[#005C47] text-[10px] font-semibold leading-none whitespace-nowrap shrink-0">
        MBank
      </span>
    );
  }
  return (
    <span className="px-1.5 py-0.5 rounded-md bg-[#E0F354]/45 text-[#142219] text-[10px] font-semibold leading-none whitespace-nowrap shrink-0">
      Wallet
    </span>
  );
}

function renderTxMeta(tx: Transaction) {
  if (tx.type === 'expense') {
    const cat = getCategoryMeta(tx.category);
    const token = getCategoryColor(tx.category);
    return (
      <div className="mt-0.5 flex flex-wrap items-center gap-1 min-w-0">
        <span
          style={{ backgroundColor: token.softBg, color: token.softText }}
          className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold leading-none shrink-0"
        >
          {cat.shortLabel}
        </span>
        {renderAccountChip(tx)}
      </div>
    );
  }
  if (tx.type === 'income') {
    return (
      <div className="mt-0.5 flex flex-wrap items-center gap-1 min-w-0">
        <span className="px-1.5 py-0.5 rounded-md bg-[#DDF1EB] text-[#0C4746] text-[10px] font-semibold leading-none shrink-0">
          {tx.incomeTag ?? 'Masuk'}
        </span>
        {renderAccountChip(tx)}
      </div>
    );
  }
  if (tx.type === 'withdrawal') {
    return (
      <div className="mt-0.5 flex flex-wrap items-center gap-1 min-w-0">
        <span className="px-1.5 py-0.5 rounded-md bg-[#E3ECF0] text-[#1A3E4D] text-[10px] font-semibold leading-none shrink-0">
          Tarik Tunai
        </span>
        {renderAccountChip(tx)}
      </div>
    );
  }
  const slh = getCategoryColor('Slh');
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-1 min-w-0">
      <span
        style={{ backgroundColor: slh.softBg, color: slh.softText }}
        className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold leading-none shrink-0"
      >
        Selisih
      </span>
      {renderAccountChip(tx)}
    </div>
  );
}

function getTxAmountDisplay(tx: Transaction): { text: string; toneClass: string } {
  if (tx.type === 'income') {
    return { text: `+${formatIDR(Math.abs(tx.amount))}`, toneClass: 'text-[var(--accent)]' };
  }
  if (tx.type === 'expense') {
    return { text: `-${formatIDR(Math.abs(tx.amount))}`, toneClass: 'text-[var(--danger)]' };
  }
  if (tx.type === 'withdrawal') {
    return { text: formatIDR(Math.abs(tx.amount)), toneClass: 'text-[var(--ink-primary)]' };
  }
  if (tx.amount >= 0) {
    return { text: `+${formatIDR(tx.amount)}`, toneClass: 'text-[#495D5A]' };
  }
  return { text: `-${formatIDR(Math.abs(tx.amount))}`, toneClass: 'text-[#495D5A]' };
}

export function DailyTab({
  state,
  monthlyPlan,
  selectedMonth,
  manualUnlockedDates,
  onChangeMonth,
  onEditTransaction,
  onDuplicateTransaction,
  onDeleteTransaction,
  onToggleTxLock,
  onToggleDateLock,
  onOpenAdd,
  onOpenCekAct,
  onOpenCheckpoint,
}: DailyTabProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('feed');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [tableCollapsedDates, setTableCollapsedDates] = useState<Record<string, boolean>>({});
  const [feedExpandOverrides, setFeedExpandOverrides] = useState<Record<string, boolean>>({});
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [budgetMode, setBudgetMode] = useState<DailyBudgetMode>(() => loadDailyBudgetMode());

  const handleToggleBudgetMode = (nextMode: DailyBudgetMode) => {
    setBudgetMode(nextMode);
    try {
      localStorage.setItem(DAILY_BUDGET_MODE_KEY, nextMode);
    } catch {
      // Ignore storage errors
    }
  };

  const isCurrentMonth = selectedMonth === getCurrentMonthKey();

  const ledger = useMemo(
    () => computeMonthlyLedger(state, selectedMonth),
    [state, selectedMonth]
  );

  // Kalkulasi kartu strip "Budget Hari Ini" (hanya untuk bulan berjalan & jika ada pos variabel)
  const dailyBudget = useMemo(() => {
    if (!isCurrentMonth || !monthlyPlan) return null;
    const varItems = monthlyPlan.planItems.filter((it) => it.jenis === 'variabel');
    if (varItems.length === 0) return null;

    const varCategories = new Set<ExpenseCategoryCode>(varItems.map((it) => it.kategori));
    const totalVariabel = varItems.reduce((s, it) => s + it.nominal, 0);
    if (totalVariabel <= 0) return null;

    const todayISO = getTodayISO();
    let terpakaiHariIni = 0;
    let terpakaiSampaiKemarin = 0;

    for (const tx of ledger.monthTransactions) {
      if (tx.type !== 'expense') continue;
      if (tx.category === 'Slh' || tx.category === 'Tab') continue;
      const code = (tx.category ?? 'Kns') as ExpenseCategoryCode;
      if (!varCategories.has(code)) continue;
      const amt = Math.abs(tx.amount);
      if (tx.date === todayISO) terpakaiHariIni += amt;
      else if (tx.date < todayISO) terpakaiSampaiKemarin += amt;
    }

    const [yStr, mStr] = selectedMonth.split('-');
    const daysInMonth = new Date(Number(yStr), Number(mStr), 0).getDate();
    const todayDate = Number(todayISO.slice(8, 10));
    const remainingDays = Math.max(1, daysInMonth - todayDate + 1);

    const dynamicBudget = Math.max(
      0,
      Math.round((totalVariabel - terpakaiSampaiKemarin) / remainingDays)
    );
    const flatBudget = Math.round(totalVariabel / daysInMonth);
    const activeBudget = budgetMode === 'dynamic' ? dynamicBudget : flatBudget;
    const remainingToday = activeBudget - terpakaiHariIni;
    const ratio = activeBudget > 0 ? (terpakaiHariIni / activeBudget) * 100 : terpakaiHariIni > 0 ? 101 : 0;
    const barPct = Math.min(100, Math.round(ratio));
    const barColor = ratio > 100 ? '#A63B30' : ratio >= 80 ? '#D97400' : '#005C47';

    return {
      terpakaiHariIni,
      activeBudget,
      dynamicBudget,
      flatBudget,
      remainingToday,
      barPct,
      barColor,
    };
  }, [isCurrentMonth, monthlyPlan, ledger.monthTransactions, selectedMonth, budgetMode]);

  const filteredTransactions = useMemo(
    () =>
      searchQuery.trim()
        ? ledger.monthTransactions.filter((tx) => matchesTransactionQuery(tx, searchQuery))
        : ledger.monthTransactions,
    [ledger.monthTransactions, searchQuery]
  );

  const groupedByDate = useMemo<DateGroup[]>(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of filteredTransactions) {
      const list = map.get(tx.date);
      if (list) list.push(tx);
      else map.set(tx.date, [tx]);
    }
    return Array.from(map.entries()).map(([date, items]) => {
      const totalExpense = items.reduce((sum, tx) => {
        if (tx.type === 'expense') return sum + Math.abs(tx.amount);
        if (tx.type === 'adjustment' && tx.amount < 0) return sum + Math.abs(tx.amount);
        return sum;
      }, 0);
      return {
        date,
        items,
        allLocked: isDateEffectivelyLocked(date, items, manualUnlockedDates),
        totalExpense,
      };
    });
  }, [filteredTransactions, manualUnlockedDates]);

  const toggleTableCollapseDate = (date: string) => {
    setTableCollapsedDates((prev) => ({
      ...prev,
      [date]: !prev[date],
    }));
  };

  const isFeedDateExpanded = (date: string, index: number): boolean => {
    if (date in feedExpandOverrides) {
      return feedExpandOverrides[date];
    }
    // Bulan berjalan: hanya 1 tanggal terbaru terbuka. Bulan lewat (arsip): semua collapsed.
    return isCurrentMonth && index === 0;
  };

  const toggleFeedDate = (date: string, index: number) => {
    const currentlyExpanded = isFeedDateExpanded(date, index);
    setFeedExpandOverrides((prev) => ({
      ...prev,
      [date]: !currentlyExpanded,
    }));
  };

const GROUP_CARD_CLASS =
  'bg-white rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.06)] overflow-hidden';

  return (
    <div className="space-y-4">
      {/* Header Pemilih Bulan + Toggle Feed/Tabel (pill soft-polished & mars-sparkling) */}
      <header className="flex items-center justify-between gap-2 min-w-0 pt-0.5">
        <div className="flex items-center gap-0.5 bg-white border border-[#005C47]/10 shadow-[0_1px_2px_rgba(12,34,32,0.05)] rounded-full p-0.5 min-w-0 shrink">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, -1))}
            className="w-7 h-7 min-[400px]:w-8 min-[400px]:h-8 shrink-0 inline-flex items-center justify-center rounded-full text-[#005C47] hover:bg-[#ECFDF3] active:scale-95 transition-transform"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="px-1.5 min-[400px]:px-2 text-[12px] min-[400px]:text-[13px] font-semibold text-[#142323] text-center whitespace-nowrap tabular-nums">
            <span className="min-[400px]:hidden">{formatShortMonthLabel(selectedMonth)}</span>
            <span className="hidden min-[400px]:inline">{formatMonthLabel(selectedMonth)}</span>
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, 1))}
            className="w-7 h-7 min-[400px]:w-8 min-[400px]:h-8 shrink-0 inline-flex items-center justify-center rounded-full text-[#005C47] hover:bg-[#ECFDF3] active:scale-95 transition-transform"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Mode tampilan transaksi"
          className="inline-flex items-center bg-white border border-[#005C47]/10 shadow-[0_1px_2px_rgba(12,34,32,0.05)] rounded-full p-0.5 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'feed'}
            onClick={() => setViewMode('feed')}
            className={`inline-flex items-center gap-1 px-2.5 min-[400px]:px-3 h-7 min-[400px]:h-8 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'feed'
                ? 'bg-[#005C47] text-white'
                : 'text-[#4B5D5C] hover:text-[#142323]'
            }`}
          >
            <LayoutList className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Feed</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'table'}
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1 px-2.5 min-[400px]:px-3 h-7 min-[400px]:h-8 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'table'
                ? 'bg-[#005C47] text-white'
                : 'text-[#4B5D5C] hover:text-[#142323]'
            }`}
          >
            <Table2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Tabel</span>
          </button>
        </div>
      </header>

      {/* Kartu Saldo MBank & Wallet */}
      <BalanceCards
        closingBalance={ledger.closingBalance}
        openingBalance={ledger.openingBalance}
        hasCheckpoint={ledger.hasCheckpoint}
        onOpenCekAct={onOpenCekAct}
      />

      {/* Strip Ringkas "Budget Hari Ini" (hanya bulan berjalan & jika ada pos variabel di Plotting) */}
      {dailyBudget && (
        <section
          aria-label="Budget hari ini"
          className="bg-white rounded-[20px] border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-3.5 py-2.5 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-bold text-[#142323] whitespace-nowrap">
                Budget Hari Ini
              </span>
              <div
                role="group"
                aria-label="Mode hitung budget harian"
                className="inline-flex items-center bg-[#F4F7F6] rounded-full p-0.5 shrink-0"
              >
                <button
                  type="button"
                  aria-pressed={budgetMode === 'dynamic'}
                  onClick={() => handleToggleBudgetMode('dynamic')}
                  className={`px-2 h-5 rounded-full text-[9.5px] font-semibold transition-colors whitespace-nowrap ${
                    budgetMode === 'dynamic'
                      ? 'bg-[#005C47] text-white'
                      : 'text-[#4B5D5C]'
                  }`}
                >
                  Dinamis
                </button>
                <button
                  type="button"
                  aria-pressed={budgetMode === 'flat'}
                  onClick={() => handleToggleBudgetMode('flat')}
                  className={`px-2 h-5 rounded-full text-[9.5px] font-semibold transition-colors whitespace-nowrap ${
                    budgetMode === 'flat'
                      ? 'bg-[#005C47] text-white'
                      : 'text-[#4B5D5C]'
                  }`}
                >
                  Tetap
                </button>
              </div>
            </div>

            <span className="text-[11px] font-semibold text-[#4B5D5C] tabular-nums whitespace-nowrap shrink-0">
              <strong className="text-[#142323]">{formatIDR(dailyBudget.terpakaiHariIni)}</strong>
              {' / '}
              {formatIDR(dailyBudget.activeBudget)}
            </span>
          </div>

          <div className="h-1.5 rounded-full bg-[#ECF1F0] overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${dailyBudget.barPct}%`, backgroundColor: dailyBudget.barColor }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[10px] tabular-nums">
            <span
              className={`font-semibold ${
                dailyBudget.remainingToday < 0 ? 'text-[#A63B30]' : 'text-[#005C47]'
              }`}
            >
              {dailyBudget.remainingToday < 0
                ? `Lewat ${formatIDR(Math.abs(dailyBudget.remainingToday))}`
                : `Sisa ${formatIDR(dailyBudget.remainingToday)}`}
            </span>
            <span className="text-[#6B7E7B] font-medium">
              {budgetMode === 'dynamic'
                ? `Flat: ${formatIDR(dailyBudget.flatBudget)}/hr`
                : `Dinamis: ${formatIDR(dailyBudget.dynamicBudget)}/hr`}
            </span>
          </div>
        </section>
      )}

      {/* Pencarian Transaksi (Feed & Tabel) */}
      {ledger.monthTransactions.length > 0 && (
        <div className="relative">
          <Search
            className="w-4 h-4 text-[#6B7E7B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, kategori, akun..."
            aria-label="Cari transaksi"
            className="w-full h-10 pl-10 pr-9 rounded-full bg-white border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] text-[16px] text-[#142323] placeholder:text-[#6B7E7B] focus:outline-none focus:border-[#005C47]/40 focus:ring-2 focus:ring-[#005C47]/15"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Bersihkan pencarian"
              className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#6B7E7B] hover:bg-[#F4F7F6] absolute right-2 top-1/2 -translate-y-1/2"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Empty State */}
      {groupedByDate.length === 0 ? (
        <div className={`${GROUP_CARD_CLASS} p-6 text-center`}>
          <p className="text-sm font-semibold text-[#142323]">
            {searchQuery.trim()
              ? `Tidak ada transaksi cocok untuk "${searchQuery.trim()}"`
              : `Belum ada transaksi di ${formatMonthLabel(selectedMonth)}`}
          </p>
          <p className="mt-1 text-xs text-[#4B5D5C]">
            {searchQuery.trim()
              ? 'Coba kata kunci lain atau bersihkan pencarian.'
              : 'Catat pengeluaran, pemasukan, atau tarik tunai untuk mulai melacak saldo harian.'}
          </p>
          {searchQuery.trim() ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-4 inline-flex items-center gap-1.5 px-4 h-9 rounded-full text-xs font-semibold bg-[#ECFDF3] text-[#005C47]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bersihkan Pencarian</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAdd}
              className="mt-4 inline-flex items-center gap-1.5 px-4 h-10 rounded-full text-xs font-semibold bg-[#005C47] text-white hover:bg-[#004A39] active:scale-[0.98] transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Catat Transaksi</span>
            </button>
          )}
        </div>
      ) : viewMode === 'feed' && !isCurrentMonth ? (
        /* Mode Feed Bulan Lewat / Arsip */
        <ArchiveFeedView
          key={selectedMonth}
          selectedMonth={selectedMonth}
          ledger={ledger}
          searchQuery={searchQuery}
          manualUnlockedDates={manualUnlockedDates}
          onEditTransaction={onEditTransaction}
          onDuplicateTransaction={onDuplicateTransaction}
          onDeleteTransaction={onDeleteTransaction}
          onToggleTxLock={onToggleTxLock}
          onToggleDateLock={onToggleDateLock}
          onSwitchToTable={() => setViewMode('table')}
          onOpenCheckpoint={onOpenCheckpoint}
        />
      ) : viewMode === 'feed' ? (
        /* Mode Feed (Fokus Catat & Ringkas - Bulan Berjalan) */
        <div className="space-y-2.5">
          {groupedByDate.map((group, idx) => {
            const expanded = isFeedDateExpanded(group.date, idx);
            const expenseLabel =
              group.totalExpense > 0 ? `-${formatIDR(group.totalExpense)}` : 'Rp0';

            if (!expanded) {
              return (
                <div
                  key={group.date}
                  className="bg-white border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-[20px] flex items-center justify-between px-3.5 py-2 hover:bg-[#F7FAF9] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => toggleFeedDate(group.date, idx)}
                    className="flex-1 min-w-0 flex items-center gap-2 text-left min-h-[36px]"
                    aria-expanded={false}
                  >
                    <ChevronRight className="w-4 h-4 text-[#8DA09C] shrink-0" aria-hidden="true" />
                    <span className="text-[13px] font-semibold text-[#142323] truncate">
                      {formatDateHeader(group.date)}
                    </span>
                    <span className="text-[11px] text-[#4B5D5C] shrink-0">
                      · {group.items.length} tx
                    </span>
                    <span className="text-[12px] font-semibold text-[var(--danger)] tabular-nums shrink-0 ml-auto pr-1">
                      {expenseLabel}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleDateLock(group.date, !group.allLocked)}
                    className="w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full text-[#6B7E7B] hover:bg-[#ECFDF3]"
                    aria-label={
                      group.allLocked
                        ? `Buka kunci semua transaksi tanggal ${group.date}`
                        : `Kunci semua transaksi tanggal ${group.date}`
                    }
                  >
                    {group.allLocked ? (
                      <Lock className="w-3.5 h-3.5 text-[#005C47]" aria-hidden="true" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                    )}
                  </button>
                </div>
              );
            }

            return (
              <section key={group.date} className="space-y-1.5">
                <div className="flex items-center justify-between px-1.5">
                  <button
                    type="button"
                    onClick={() => toggleFeedDate(group.date, idx)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#4B5D5C] hover:text-[#142323] min-h-[28px]"
                    aria-expanded={true}
                  >
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{formatDateHeader(group.date)}</span>
                    <span className="font-medium normal-case tracking-normal tabular-nums">
                      · {group.items.length} tx · {expenseLabel}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleDateLock(group.date, !group.allLocked)}
                    className="inline-flex items-center gap-1 px-2.5 h-7 rounded-full text-[11px] font-semibold text-[#4B5D5C] hover:bg-white transition-colors"
                    aria-label={
                      group.allLocked
                        ? `Buka kunci semua transaksi tanggal ${group.date}`
                        : `Kunci semua transaksi tanggal ${group.date}`
                    }
                  >
                    {group.allLocked ? (
                      <>
                        <Lock className="w-3 h-3 text-[#005C47]" aria-hidden="true" />
                        <span className="text-[#005C47]">Terkunci</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3 h-3" aria-hidden="true" />
                        <span>Kunci Hari</span>
                      </>
                    )}
                  </button>
                </div>

                <div className={`${GROUP_CARD_CLASS} divide-y divide-[rgba(17,24,39,0.06)]`}>
                  {group.items.map((tx) => {
                    const amt = getTxAmountDisplay(tx);
                    const isCorrection =
                      tx.type === 'adjustment' || tx.category === 'Slh';
                    const effectiveLocked = isEffectivelyLocked(tx, manualUnlockedDates);
                    const catColor =
                      tx.type === 'expense' || tx.type === 'adjustment'
                        ? getCategoryColor(tx.category)
                        : null;
                    return (
                      <SwipeableTxRow
                        key={tx.id}
                        id={tx.id}
                        isOpen={openSwipeId === tx.id}
                        onOpen={setOpenSwipeId}
                        onClose={() => setOpenSwipeId(null)}
                        onDuplicate={() => onDuplicateTransaction(tx)}
                        onDelete={() =>
                          effectiveLocked
                            ? onEditTransaction(tx)
                            : onDeleteTransaction(tx.id)
                        }
                        rowClassName={`flex items-center gap-2.5 px-3.5 py-2.5 transition-colors ${
                          isCorrection
                            ? 'bg-[#E6ECEA]'
                            : 'bg-white hover:bg-[#F7FAF9] active:bg-[#EFF5F3]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
                        >
                          <span
                            style={
                              catColor
                                ? {
                                    backgroundColor: catColor.softBg,
                                    color: catColor.softText,
                                  }
                                : undefined
                            }
                            className={`w-8 h-8 rounded-lg shrink-0 inline-flex items-center justify-center ${
                              catColor
                                ? ''
                                : tx.type === 'income'
                                  ? 'bg-[#DDF1EB] text-[#0C4746]'
                                  : 'bg-[#EAE7DF] text-[#2E2D2A]'
                            }`}
                          >
                            <CategoryIcon type={tx.type} category={tx.category} className="w-4 h-4" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <p className="text-[13px] font-semibold text-[#142323] leading-tight truncate">
                                {tx.title}
                              </p>
                              {isCorrection && (
                                <span className="px-1.5 py-0.5 rounded-full bg-[#CFD9D6] text-[10px] font-semibold text-[#1F3330] shrink-0">
                                  Koreksi
                                </span>
                              )}
                            </div>
                            {renderTxMeta(tx)}
                          </div>

                          <div className="text-right shrink-0">
                            <p className={`text-[13px] font-semibold tabular-nums ${amt.toneClass}`}>
                              {amt.text}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            tx.isLocked ? onToggleTxLock(tx.id) : onToggleDateLock(tx.date, !effectiveLocked)
                          }
                          className="w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full text-[#6B7E7B] hover:bg-[#ECFDF3]"
                          aria-label={effectiveLocked ? 'Buka kunci transaksi' : 'Kunci transaksi'}
                        >
                          {effectiveLocked ? (
                            <Lock className="w-3.5 h-3.5 text-[#005C47]" aria-hidden="true" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                          )}
                        </button>
                      </SwipeableTxRow>
                    );
                  })}
                </div>
              </section>
            );
          })}

          <div className="pt-1 flex justify-center">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full border border-[rgba(17,24,39,0.08)] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-[#F7FAF9] text-xs font-semibold text-[#4B5D5C] hover:text-[#005C47] transition-colors"
            >
              <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buka Mode Tabel untuk Review Penuh</span>
            </button>
          </div>
        </div>
      ) : (
        /* Mode Tabel Flat Spreadsheet */
        <div className="bg-white border border-[var(--border-subtle)] rounded-[20px] overflow-hidden">
          <div className="grid grid-cols-[1fr_54px_92px_34px] items-center px-3 py-2 bg-[#F4F7F6] border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[#4B5D5C]">
            <span>Item / Kat</span>
            <span>Akun</span>
            <span className="text-right">Nominal</span>
            <span className="text-center">Sts</span>
          </div>

          <div className="divide-y divide-[rgba(17,24,39,0.06)]">
            {groupedByDate.map((group) => {
              const isCollapsed = Boolean(tableCollapsedDates[group.date]);
              return (
                <div key={group.date}>
                  {/* Pemisah Header Tanggal */}
                  <div className="flex items-center justify-between px-3 py-1.5 bg-[#F7FAF9] border-b border-[rgba(17,24,39,0.06)]">
                    <button
                      type="button"
                      onClick={() => toggleTableCollapseDate(group.date)}
                      className="flex items-center gap-1.5 text-left min-h-[30px] text-xs font-semibold text-[#142323]"
                      aria-expanded={!isCollapsed}
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 text-[#6B7E7B]" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-[#6B7E7B]" aria-hidden="true" />
                      )}
                      <span>{formatDateHeader(group.date)}</span>
                      <span className="text-[11px] font-normal text-[#4B5D5C]">
                        ({group.items.length})
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleDateLock(group.date, !group.allLocked)}
                      className="inline-flex items-center gap-1 px-2 min-h-[28px] rounded-full text-[11px] font-medium text-[#4B5D5C] hover:bg-white"
                      aria-label={
                        group.allLocked
                          ? `Buka kunci tanggal ${group.date}`
                          : `Kunci tanggal ${group.date}`
                      }
                    >
                      {group.allLocked ? (
                        <Lock className="w-3 h-3 text-[#005C47]" aria-hidden="true" />
                      ) : (
                        <Unlock className="w-3 h-3" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {/* Baris Transaksi */}
                  {!isCollapsed && (
                    <div className="divide-y divide-[rgba(17,24,39,0.06)]">
                      {group.items.map((tx) => {
                        const accShort =
                          tx.type === 'withdrawal'
                            ? 'B->W'
                            : tx.type === 'adjustment' || tx.account === 'wallet'
                              ? 'Wlt'
                              : 'MBk';
                        const catShort =
                          tx.type === 'expense' || tx.type === 'adjustment'
                            ? getCategoryMeta(tx.category).code
                            : tx.type === 'income'
                              ? tx.incomeTag === 'Gaji'
                                ? 'Gaji'
                                : 'Inc'
                              : 'Trf';
                        const sign =
                          tx.type === 'income'
                            ? '+'
                            : tx.type === 'expense'
                              ? '-'
                              : tx.type === 'withdrawal'
                                ? ''
                                : tx.amount >= 0
                                  ? '+'
                                  : '-';
                        const isCorrection =
                          tx.type === 'adjustment' || tx.category === 'Slh';
                        const tone =
                          isCorrection
                            ? 'text-[#4A5E5A]'
                            : tx.type === 'income'
                              ? 'text-[var(--accent)]'
                              : tx.type === 'withdrawal'
                                ? 'text-[#142323]'
                                : 'text-[var(--danger)]';

                        return (
                          <div
                            key={tx.id}
                            className={`grid grid-cols-[1fr_54px_92px_34px] items-center px-3 py-2 text-xs ${
                              isCorrection
                                ? 'bg-[#E6ECEA]'
                                : 'hover:bg-[#F7FAF9]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onEditTransaction(tx)}
                              className="min-w-0 text-left pr-2 flex items-center gap-1.5"
                            >
                              <span
                                style={
                                  tx.type === 'expense' || tx.type === 'adjustment'
                                    ? {
                                        backgroundColor: getCategoryColor(tx.category).softBg,
                                        color: getCategoryColor(tx.category).softText,
                                      }
                                    : undefined
                                }
                                className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                                  tx.type === 'expense' || tx.type === 'adjustment'
                                    ? ''
                                    : tx.type === 'income'
                                      ? 'bg-[#DDF1EB] text-[#0C4746]'
                                      : 'bg-[#EAE7DF] text-[#2E2D2A]'
                                }`}
                              >
                                {catShort}
                              </span>
                              <span className="truncate text-[#142323] font-medium">
                                {tx.title}
                              </span>
                              {isCorrection && (
                                <span className="px-1.5 py-0.5 rounded-full bg-[#CFD9D6] text-[9px] font-semibold text-[#1F3330] shrink-0">
                                  Koreksi
                                </span>
                              )}
                            </button>

                            <span className="text-[11px] text-[#4B5D5C] tabular-nums">
                              {accShort}
                            </span>

                            <button
                              type="button"
                              onClick={() => onEditTransaction(tx)}
                              className={`text-right font-semibold tabular-nums ${tone}`}
                            >
                              {sign}
                              {formatCompactIDR(Math.abs(tx.amount))}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                tx.isLocked
                                  ? onToggleTxLock(tx.id)
                                  : onToggleDateLock(
                                      tx.date,
                                      !isEffectivelyLocked(tx, manualUnlockedDates)
                                    )
                              }
                              className="inline-flex items-center justify-center h-7 w-7 mx-auto rounded-full hover:bg-[#ECFDF3]"
                              aria-label={
                                isEffectivelyLocked(tx, manualUnlockedDates)
                                  ? 'Terkunci'
                                  : 'Terbuka'
                              }
                            >
                              {isEffectivelyLocked(tx, manualUnlockedDates) ? (
                                <Lock className="w-3 h-3 text-[#005C47]" aria-hidden="true" />
                              ) : (
                                <Unlock className="w-3 h-3 text-[#6B7E7B] opacity-50" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Sticky Footer Total Wallet & MBank */}
          <div className="sticky bottom-0 bg-[#F4F7F6] border-t border-[var(--border-subtle)] px-3 py-2.5 flex items-center justify-between text-xs tabular-nums">
            <div className="flex items-center gap-1.5">
              <span className="text-[#4B5D5C]">Wallet:</span>
              <span className="font-semibold text-[#142323]">
                Rp{formatNumber(ledger.closingBalance.wallet)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[#4B5D5C]">MBank:</span>
              <span className="font-semibold text-[#005C47]">
                Rp{formatNumber(ledger.closingBalance.mbank)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
