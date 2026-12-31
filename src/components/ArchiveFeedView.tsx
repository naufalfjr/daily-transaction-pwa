import { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Flame,
  Lock,
  SlidersHorizontal,
  Table2,
  Unlock,
  X,
} from 'lucide-react';
import {
  getCategoryColor,
  getCategoryMeta,
  USER_EXPENSE_CATEGORIES,
} from '../constants/categories';
import type { ExpenseCategoryCode, Transaction } from '../types/finance';
import {
  formatCompactIDR,
  formatIDR,
  formatMonthLabel,
  type MonthlyLedgerSummary,
} from '../utils/ledger';
import {
  isDateEffectivelyLocked,
  isEffectivelyLocked,
  matchesTransactionQuery,
} from '../utils/uiHelpers';
import { CategoryIcon } from './CategoryIcon';
import { SwipeableTxRow } from './SwipeableTxRow';

type AccountFilter = 'all' | 'mbank' | 'wallet';

interface DayGroup {
  date: string;
  items: Transaction[];
  allLocked: boolean;
  totalExpense: number;
}

interface WeekGroup {
  id: string; // W1..W5
  label: string;
  rangeLabel: string;
  days: DayGroup[];
  txCount: number;
  totalExpense: number;
}

interface ArchiveFeedViewProps {
  selectedMonth: string;
  ledger: MonthlyLedgerSummary;
  searchQuery: string;
  manualUnlockedDates: Record<string, boolean>;
  onEditTransaction: (tx: Transaction) => void;
  onDuplicateTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onToggleTxLock: (id: string) => void;
  onToggleDateLock: (date: string, locked: boolean) => void;
  onSwitchToTable: () => void;
  onOpenCheckpoint: () => void;
}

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

function formatShortDayHeader(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date);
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

function getWeekNumber(dateStr: string): number {
  const day = Number(dateStr.slice(8, 10));
  if (day <= 7) return 1;
  if (day <= 14) return 2;
  if (day <= 21) return 3;
  if (day <= 28) return 4;
  return 5;
}

function getWeekRangeLabel(weekNum: number, monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const start = (weekNum - 1) * 7 + 1;
  const end = Math.min(weekNum * 7, daysInMonth);
  const mShort = MONTH_SHORT_ID[monthIdx] ?? mStr;
  return start === end ? `${start} ${mShort}` : `${start}–${end} ${mShort}`;
}

export function ArchiveFeedView({
  selectedMonth,
  ledger,
  searchQuery,
  manualUnlockedDates,
  onEditTransaction,
  onDuplicateTransaction,
  onDeleteTransaction,
  onToggleTxLock,
  onToggleDateLock,
  onSwitchToTable,
  onOpenCheckpoint,
}: ArchiveFeedViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategoryCode | null>(null);
  const [accountFilter, setAccountFilter] = useState<AccountFilter>('all');
  const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>({});
  const [collapsedWeeks, setCollapsedWeeks] = useState<Record<string, boolean>>({});
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const dayRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const allMonthLocked =
    ledger.monthTransactions.length > 0 &&
    ledger.monthTransactions.every((t) => isEffectivelyLocked(t, manualUnlockedDates));
  const hasAnyCheckpoint = ledger.hasCheckpoint.mbank || ledger.hasCheckpoint.wallet;
  const netFlow = ledger.totalIncome - ledger.totalExpense + ledger.totalAdjustment;

  // Ringkasan kategori diurutkan dari pengeluaran terbesar agar pendorong utama langsung terbaca
  const categoryPulse = useMemo(() => {
    const totals = new Map<ExpenseCategoryCode, number>();
    let grandTotal = 0;

    for (const tx of ledger.monthTransactions) {
      if (tx.type !== 'expense') continue;
      if (accountFilter === 'mbank' && tx.account !== 'mbank') continue;
      if (accountFilter === 'wallet' && tx.account === 'mbank') continue;
      const code = (tx.category ?? 'Kns') as ExpenseCategoryCode;
      const amt = Math.abs(tx.amount);
      totals.set(code, (totals.get(code) ?? 0) + amt);
      grandTotal += amt;
    }

    const items = USER_EXPENSE_CATEGORIES.map((cat) => {
      const amount = totals.get(cat.code) ?? 0;
      const pct = grandTotal > 0 ? (amount / grandTotal) * 100 : 0;
      const token = getCategoryColor(cat.code);
      return {
        code: cat.code,
        shortLabel: cat.shortLabel,
        label: cat.label,
        amount,
        pct,
        color: token.barColor,
        token,
      };
    }).sort((a, b) => b.amount - a.amount);

    return { items, grandTotal };
  }, [ledger.monthTransactions, accountFilter]);

  // Hari terboros sesuai filter akun aktif
  const biggestDay = useMemo(() => {
    const dailyExpense = new Map<string, number>();
    for (const tx of ledger.monthTransactions) {
      if (tx.type !== 'expense') continue;
      if (accountFilter === 'mbank' && tx.account !== 'mbank') continue;
      if (accountFilter === 'wallet' && tx.account === 'mbank') continue;
      const amt = Math.abs(tx.amount);
      dailyExpense.set(tx.date, (dailyExpense.get(tx.date) ?? 0) + amt);
    }

    let bestDate: string | null = null;
    let bestAmount = 0;
    for (const [date, amount] of dailyExpense.entries()) {
      if (amount > bestAmount) {
        bestAmount = amount;
        bestDate = date;
      }
    }
    return bestDate ? { date: bestDate, amount: bestAmount } : null;
  }, [ledger.monthTransactions, accountFilter]);

  const filteredTransactions = useMemo(() => {
    return ledger.monthTransactions.filter((tx) => {
      if (accountFilter === 'mbank') {
        if (tx.type !== 'withdrawal' && tx.account !== 'mbank') return false;
      } else if (accountFilter === 'wallet') {
        if (tx.type !== 'withdrawal' && tx.account === 'mbank') return false;
      }
      if (selectedCategory) {
        if (tx.type !== 'expense' || (tx.category ?? 'Kns') !== selectedCategory) return false;
      }
      if (searchQuery.trim() && !matchesTransactionQuery(tx, searchQuery)) {
        return false;
      }
      return true;
    });
  }, [ledger.monthTransactions, accountFilter, selectedCategory, searchQuery]);

  const filteredTotals = useMemo(() => {
    let expense = 0;
    let income = 0;
    for (const tx of filteredTransactions) {
      if (tx.type === 'expense') expense += Math.abs(tx.amount);
      else if (tx.type === 'income') income += Math.abs(tx.amount);
    }
    return { count: filteredTransactions.length, expense, income };
  }, [filteredTransactions]);

  const weekGroups = useMemo<WeekGroup[]>(() => {
    const weekMap = new Map<number, Map<string, Transaction[]>>();

    for (const tx of filteredTransactions) {
      const w = getWeekNumber(tx.date);
      let dayMap = weekMap.get(w);
      if (!dayMap) {
        dayMap = new Map();
        weekMap.set(w, dayMap);
      }
      const list = dayMap.get(tx.date);
      if (list) list.push(tx);
      else dayMap.set(tx.date, [tx]);
    }

    const weekNumbers = Array.from(weekMap.keys()).sort((a, b) => b - a);
    return weekNumbers.map((wNum) => {
      const dayMap = weekMap.get(wNum)!;
      const dates = Array.from(dayMap.keys()).sort((a, b) => b.localeCompare(a));
      const days: DayGroup[] = dates.map((date) => {
        const items = dayMap.get(date)!;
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

      const txCount = days.reduce((s, d) => s + d.items.length, 0);
      const totalExpense = days.reduce((s, d) => s + d.totalExpense, 0);

      return {
        id: `W${wNum}`,
        label: `W${wNum}`,
        rangeLabel: getWeekRangeLabel(wNum, selectedMonth),
        days,
        txCount,
        totalExpense,
      };
    });
  }, [filteredTransactions, selectedMonth, manualUnlockedDates]);

  const handleToggleCategory = (code: ExpenseCategoryCode) => {
    setSelectedCategory((prev) => (prev === code ? null : code));
  };

  const handleFocusBiggestDay = () => {
    if (!biggestDay) return;
    setSelectedCategory(null);
    const weekId = `W${getWeekNumber(biggestDay.date)}`;
    setCollapsedWeeks((prev) => ({ ...prev, [weekId]: false }));
    setExpandedDates((prev) => ({ ...prev, [biggestDay.date]: true }));

    requestAnimationFrame(() => {
      const el = dayRefs.current[biggestDay.date];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  const toggleDate = (date: string) => {
    setExpandedDates((prev) => ({ ...prev, [date]: !prev[date] }));
  };

  const toggleWeek = (weekId: string) => {
    setCollapsedWeeks((prev) => ({ ...prev, [weekId]: !prev[weekId] }));
  };

  const hasFilter = selectedCategory !== null || accountFilter !== 'all';

  return (
    <div className="space-y-4">
      {/* 1. Strip Ringkasan Bulan (grouped inset iOS / soft-polished) */}
      <section
        aria-label={`Ringkasan arsip ${formatMonthLabel(selectedMonth)}`}
        className="pb-3 border-b border-[rgba(17,24,39,0.08)] flex flex-wrap items-center justify-between gap-2 text-xs"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 tabular-nums min-w-0">
          <div className="min-w-0">
            <p className="text-[11px] text-[#4B5D5C]">Masuk</p>
            <p className="text-xs font-bold text-[#005C47]">
              +{formatCompactIDR(ledger.totalIncome)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#4B5D5C]">Keluar</p>
            <p className="text-xs font-bold text-[var(--danger)]">
              -{formatCompactIDR(ledger.totalExpense)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#4B5D5C]">Arus bersih</p>
            <p
              className={`text-xs font-bold ${
                netFlow >= 0 ? 'text-[#005C47]' : 'text-[var(--danger)]'
              }`}
            >
              {netFlow > 0 ? `+${formatCompactIDR(netFlow)}` : formatCompactIDR(netFlow)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
              allMonthLocked ? 'text-[#005C47]' : 'text-[#4B5D5C]'
            }`}
          >
            {allMonthLocked ? (
              <>
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Terkunci</span>
              </>
            ) : (
              <>
                <Unlock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Arsip</span>
              </>
            )}
          </span>
          <button
            type="button"
            onClick={onOpenCheckpoint}
            className={`inline-flex items-center gap-1 px-2.5 h-7 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
              hasAnyCheckpoint
                ? 'bg-[#005C47] text-white'
                : 'bg-white border border-[rgba(17,24,39,0.08)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] text-[#142323] hover:text-[#005C47]'
            }`}
            aria-label="Atur checkpoint saldo bulan ini di tab Sistem"
          >
            <SlidersHorizontal className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Checkpoint</span>
          </button>
        </div>
      </section>

      {/* 2. Ringkasan Kategori Interaktif (soft-polished card) */}
      <section
        aria-label="Proporsi pengeluaran per kategori"
        className="bg-white rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.06)] p-4 space-y-3"
      >
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#142323]">Ringkasan Kategori</h2>
            <p className="text-[11px] text-[#4B5D5C] mt-0.5 tabular-nums">
              {selectedCategory
                ? `Filter ${getCategoryMeta(selectedCategory).label} aktif`
                : `Total keluar ${formatIDR(categoryPulse.grandTotal)}`}
            </p>
          </div>
          {selectedCategory && (
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className="inline-flex items-center gap-1 px-2.5 h-7 rounded-full bg-[#005C47] text-[11px] font-semibold text-white"
            >
              <X className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Segmented Bar Tebal h-3 */}
        <div
          className="h-3 w-full rounded-full bg-[#ECF1F0] overflow-hidden flex gap-0.5 p-0.5"
          role="presentation"
        >
          {categoryPulse.grandTotal > 0 ? (
            categoryPulse.items
              .filter((item) => item.amount > 0)
              .map((item) => {
                const isActive = selectedCategory === item.code;
                const isDimmed = selectedCategory !== null && !isActive;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => handleToggleCategory(item.code)}
                    style={{
                      width: `${Math.max(item.pct, 3)}%`,
                      backgroundColor: item.color,
                    }}
                    className={`h-full rounded-sm transition-all ${
                      isActive
                        ? 'ring-2 ring-[#142323] opacity-100'
                        : isDimmed
                          ? 'opacity-25'
                          : 'opacity-100'
                    }`}
                    aria-label={`Filter kategori ${item.label} ${formatIDR(item.amount)}`}
                    title={`${item.label}: ${formatIDR(item.amount)}`}
                  />
                );
              })
          ) : (
            <div className="w-full h-full rounded-full bg-[#DCE5E3]" />
          )}
        </div>

        {/* Compact pill 2 kolom flat (tanpa border & shadow) */}
        <div className="grid grid-cols-2 gap-2 min-w-0">
          {categoryPulse.items.map((item) => {
            const isActive = selectedCategory === item.code;
            const hasSpend = item.amount > 0;
            const pctLabel = hasSpend ? `${Math.round(item.pct)}%` : '0%';
            return (
              <button
                key={item.code}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleToggleCategory(item.code)}
                style={
                  isActive
                    ? {
                        backgroundColor: item.token.solidBg,
                        color: item.token.solidText,
                      }
                    : {
                        backgroundColor: item.token.softBg,
                        color: item.token.softText,
                      }
                }
                className="flex items-center justify-between gap-2 px-3 py-2.5 min-w-0 min-h-[40px] rounded-2xl text-left transition-transform active:scale-95"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: isActive ? item.token.solidText : item.token.barColor,
                    }}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-bold truncate">{item.shortLabel}</span>
                  <span className="text-[11px] font-medium tabular-nums shrink-0 opacity-80">
                    {pctLabel}
                  </span>
                </span>
                <span className="text-xs font-bold tabular-nums shrink-0">
                  {hasSpend ? formatCompactIDR(item.amount) : '0'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Filter Akun & Badge Terboros dalam satu baris */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div
            role="group"
            aria-label="Filter akun"
            className="inline-flex items-center bg-white border border-[#005C47]/10 shadow-[0_1px_2px_rgba(12,34,32,0.05)] rounded-full p-0.5 shrink-0"
          >
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'mbank', label: 'MBank' },
                { id: 'wallet', label: 'Wallet' },
              ] as { id: AccountFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={accountFilter === opt.id}
                onClick={() => setAccountFilter(opt.id)}
                className={`px-2.5 h-7 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  accountFilter === opt.id
                    ? 'bg-[#005C47] text-white'
                    : 'text-[#4B5D5C] hover:text-[#142323]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {biggestDay && (
            <button
              type="button"
              onClick={handleFocusBiggestDay}
              className="inline-flex items-center gap-1 px-3 h-8 rounded-full bg-[var(--danger)] text-[11px] font-semibold text-white whitespace-nowrap shrink-0 active:scale-95 transition-transform"
            >
              <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                Terboros {biggestDay.date.slice(8, 10)}{' '}
                {MONTH_SHORT_ID[Number(biggestDay.date.slice(5, 7)) - 1]}{' '}
                <strong className="tabular-nums font-bold">
                  -{formatCompactIDR(biggestDay.amount)}
                </strong>
              </span>
            </button>
          )}
        </div>

        {hasFilter && (
          <div className="flex items-center justify-between px-1 text-xs text-[#4B5D5C] tabular-nums">
            <span>
              Menampilkan <strong className="text-[#142323]">{filteredTotals.count} tx</strong>
              {filteredTotals.expense > 0 && ` · Keluar -${formatIDR(filteredTotals.expense)}`}
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                setAccountFilter('all');
              }}
              className="font-semibold text-[#005C47] hover:underline"
            >
              Reset filter
            </button>
          </div>
        )}
      </div>

      {/* 4. Riwayat Mingguan (W1–W5) grouped inset iOS */}
      {weekGroups.length === 0 ? (
        <div className="bg-white border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-[24px] p-6 text-center">
          <p className="text-sm font-semibold text-[#142323]">
            Tidak ada transaksi yang cocok dengan filter
          </p>
          <p className="mt-1 text-xs text-[#4B5D5C]">
            Ubah pilihan kategori atau akun untuk melihat riwayat bulan ini.
          </p>
          {hasFilter && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                setAccountFilter('all');
              }}
              className="mt-3 px-4 h-9 rounded-full bg-[#ECFDF3] text-xs font-semibold text-[#005C47]"
            >
              Tampilkan Semua
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {weekGroups.map((week) => {
            const weekCollapsed = Boolean(collapsedWeeks[week.id]);
            return (
              <section key={week.id} className="space-y-1.5">
                {/* Header minggu langsung di atas canvas agar ritme lega */}
                <button
                  type="button"
                  onClick={() => toggleWeek(week.id)}
                  aria-expanded={!weekCollapsed}
                  className="w-full px-1.5 py-0.5 flex items-center justify-between gap-2 text-left group"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {weekCollapsed ? (
                      <ChevronRight
                        className="w-3.5 h-3.5 text-[#6B7E7B] shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <ChevronDown
                        className="w-3.5 h-3.5 text-[#6B7E7B] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#005C47] shrink-0">
                      {week.label}
                    </span>
                    <span className="text-xs font-semibold text-[#142323] truncate">
                      {week.rangeLabel}
                    </span>
                    <span className="text-[11px] text-[#4B5D5C] shrink-0">
                      · {week.txCount} tx
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[var(--danger)] tabular-nums shrink-0">
                    {week.totalExpense > 0 ? `-${formatCompactIDR(week.totalExpense)}` : 'Rp0'}
                  </span>
                </button>

                {/* Satu permukaan white inset card per minggu dengan hairline divider */}
                {!weekCollapsed && (
                  <div className="bg-white rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.06)] divide-y divide-[rgba(17,24,39,0.06)] overflow-hidden">
                    {week.days.map((day) => {
                      const isExpanded = Boolean(expandedDates[day.date]);
                      const expenseLabel =
                        day.totalExpense > 0 ? `-${formatIDR(day.totalExpense)}` : 'Rp0';

                      return (
                        <div
                          key={day.date}
                          ref={(el) => {
                            dayRefs.current[day.date] = el;
                          }}
                        >
                          <div className="flex items-center justify-between pl-3.5 pr-2 py-1.5 hover:bg-[#F7FAF9] transition-colors">
                            <button
                              type="button"
                              onClick={() => toggleDate(day.date)}
                              aria-expanded={isExpanded}
                              className="flex-1 min-w-0 flex items-center gap-2 text-left min-h-[40px]"
                            >
                              {isExpanded ? (
                                <ChevronDown
                                  className="w-3.5 h-3.5 text-[#6B7E7B] shrink-0"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ChevronRight
                                  className="w-3.5 h-3.5 text-[#8DA09C] shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="text-[13px] font-semibold text-[#142323] shrink-0">
                                {formatShortDayHeader(day.date)}
                              </span>
                              <span className="text-[11px] text-[#4B5D5C] shrink-0">
                                {day.items.length} tx
                              </span>
                              <span className="text-[13px] font-semibold text-[var(--danger)] tabular-nums shrink-0 ml-auto pr-1">
                                {expenseLabel}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onToggleDateLock(day.date, !day.allLocked)}
                              className="w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full text-[#6B7E7B] hover:bg-[#ECFDF3]"
                              aria-label={
                                day.allLocked
                                  ? `Buka kunci semua transaksi tanggal ${day.date}`
                                  : `Kunci semua transaksi tanggal ${day.date}`
                              }
                            >
                              {day.allLocked ? (
                                <Lock className="w-3.5 h-3.5 text-[#005C47]" aria-hidden="true" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5 text-[#6B7E7B]" aria-hidden="true" />
                              )}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="bg-[#F7FAF9] border-t border-[rgba(17,24,39,0.06)] divide-y divide-[rgba(17,24,39,0.06)]">
                              {day.items.map((tx) => {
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
                                    rowClassName={`flex items-center gap-2.5 ${
                                      isCorrection
                                        ? 'bg-[#E6ECEA] px-4 py-3'
                                        : 'bg-[#F7FAF9] pl-9 pr-2 py-2'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => onEditTransaction(tx)}
                                      className="flex-1 min-w-0 flex items-center gap-2.5 text-left min-h-[38px]"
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
                                        <CategoryIcon
                                          type={tx.type}
                                          category={tx.category}
                                          className="w-3.5 h-3.5"
                                        />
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
                                      <p
                                        className={`text-[13px] font-semibold tabular-nums shrink-0 ${amt.toneClass}`}
                                      >
                                        {amt.text}
                                      </p>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        tx.isLocked
                                          ? onToggleTxLock(tx.id)
                                          : onToggleDateLock(tx.date, !effectiveLocked)
                                      }
                                      className="w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full text-[#6B7E7B] hover:bg-white"
                                      aria-label={
                                        effectiveLocked ? 'Buka kunci transaksi' : 'Kunci transaksi'
                                      }
                                    >
                                      {effectiveLocked ? (
                                        <Lock
                                          className="w-3.5 h-3.5 text-[#005C47]"
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <Unlock
                                          className="w-3.5 h-3.5 text-[#6B7E7B]"
                                          aria-hidden="true"
                                        />
                                      )}
                                    </button>
                                  </SwipeableTxRow>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Pintas ke Mode Tabel */}
      <div className="pt-1 flex justify-center">
        <button
          type="button"
          onClick={onSwitchToTable}
          className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full border border-[rgba(17,24,39,0.08)] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-[#F7FAF9] text-xs font-semibold text-[#4B5D5C] hover:text-[#005C47] transition-colors"
        >
          <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Buka Mode Tabel untuk Review Penuh</span>
        </button>
      </div>
    </div>
  );
}
