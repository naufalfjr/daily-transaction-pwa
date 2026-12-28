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
  shiftMonthKey,
} from '../utils/ledger';
import {
  isDateEffectivelyLocked,
  isEffectivelyLocked,
  matchesTransactionQuery,
} from '../utils/uiHelpers';
import type { LedgerState } from '../types/finance';
import { ArchiveFeedView } from './ArchiveFeedView';
import { BalanceCards } from './BalanceCards';
import { CategoryIcon } from './CategoryIcon';

interface DailyTabProps {
  state: LedgerState;
  selectedMonth: string;
  manualUnlockedDates: Record<string, boolean>;
  onChangeMonth: (monthKey: string) => void;
  onEditTransaction: (tx: Transaction) => void;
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
  selectedMonth,
  manualUnlockedDates,
  onChangeMonth,
  onEditTransaction,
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

  const isCurrentMonth = selectedMonth === getCurrentMonthKey();

  const ledger = useMemo(
    () => computeMonthlyLedger(state, selectedMonth),
    [state, selectedMonth]
  );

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

  return (
    <div className="space-y-4">
      {/* Header Pemilih Bulan + Toggle Feed/Tabel */}
      <header className="flex items-center justify-between gap-2 min-w-0 pt-1">
        <div className="flex items-center gap-0.5 bg-[var(--surface-card)] rounded-2xl p-1 min-w-0 shrink">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, -1))}
            className="w-8 h-8 min-[400px]:w-9 min-[400px]:h-9 shrink-0 inline-flex items-center justify-center rounded-xl text-[var(--ink-primary)] hover:bg-[var(--bg-app)] active:scale-95 transition-transform"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="px-1.5 min-[400px]:px-2 text-[13px] min-[400px]:text-sm font-semibold text-[var(--ink-primary)] text-center whitespace-nowrap">
            <span className="min-[400px]:hidden">{formatShortMonthLabel(selectedMonth)}</span>
            <span className="hidden min-[400px]:inline">{formatMonthLabel(selectedMonth)}</span>
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, 1))}
            className="w-8 h-8 min-[400px]:w-9 min-[400px]:h-9 shrink-0 inline-flex items-center justify-center rounded-xl text-[var(--ink-primary)] hover:bg-[var(--bg-app)] active:scale-95 transition-transform"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Mode tampilan transaksi"
          className="inline-flex items-center bg-[var(--surface-card)] rounded-2xl p-1 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'feed'}
            onClick={() => setViewMode('feed')}
            className={`inline-flex items-center gap-1 px-2.5 min-[400px]:px-3 min-h-[32px] min-[400px]:min-h-[36px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'feed'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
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
            className={`inline-flex items-center gap-1 px-2.5 min-[400px]:px-3 min-h-[32px] min-[400px]:min-h-[36px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'table'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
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

      {/* Pencarian Transaksi (Feed & Tabel) */}
      {ledger.monthTransactions.length > 0 && (
        <div className="relative">
          <Search
            className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, kategori, akun..."
            aria-label="Cari transaksi"
            className="w-full pl-10 pr-9 min-h-[40px] rounded-2xl bg-[var(--surface-card)] text-[16px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Bersihkan pencarian"
              className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-app)] absolute right-2 top-1/2 -translate-y-1/2"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Empty State */}
      {groupedByDate.length === 0 ? (
        <div className="bg-[var(--surface-card)] rounded-3xl p-6 text-center">
          <p className="text-sm font-semibold text-[var(--ink-primary)]">
            {searchQuery.trim()
              ? `Tidak ada transaksi cocok untuk "${searchQuery.trim()}"`
              : `Belum ada transaksi di ${formatMonthLabel(selectedMonth)}`}
          </p>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            {searchQuery.trim()
              ? 'Coba kata kunci lain atau bersihkan pencarian.'
              : 'Catat pengeluaran, pemasukan, atau tarik tunai untuk mulai melacak saldo harian.'}
          </p>
          {searchQuery.trim() ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-4 inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-2xl text-xs font-semibold bg-[var(--bg-app)] text-[var(--accent)]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bersihkan Pencarian</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAdd}
              className="mt-4 inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl text-xs font-semibold btn-matcha-tactile"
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
                  className="bg-[var(--surface-card)] border border-[#E6E0CE] rounded-2xl flex items-center justify-between px-3.5 py-2.5 hover:bg-[#FCF9F2] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => toggleFeedDate(group.date, idx)}
                    className="flex-1 min-w-0 flex items-center gap-2 text-left min-h-[36px]"
                    aria-expanded={false}
                  >
                    <ChevronRight className="w-4 h-4 text-[var(--ink-muted)] shrink-0" aria-hidden="true" />
                    <span className="text-xs font-semibold text-[var(--ink-primary)] truncate">
                      {formatDateHeader(group.date)}
                    </span>
                    <span className="text-[11px] text-[var(--ink-muted)] shrink-0">
                      · {group.items.length} tx
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--danger)] tabular-nums shrink-0 ml-auto pr-1">
                      {expenseLabel}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleDateLock(group.date, !group.allLocked)}
                    className="w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[#F6F3E7]"
                    aria-label={
                      group.allLocked
                        ? `Buka kunci semua transaksi tanggal ${group.date}`
                        : `Kunci semua transaksi tanggal ${group.date}`
                    }
                  >
                    {group.allLocked ? (
                      <Lock className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                    )}
                  </button>
                </div>
              );
            }

            return (
              <section key={group.date} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={() => toggleFeedDate(group.date, idx)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] min-h-[30px]"
                    aria-expanded={true}
                  >
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{formatDateHeader(group.date)}</span>
                    <span className="font-normal">
                      · {group.items.length} tx · {expenseLabel}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleDateLock(group.date, !group.allLocked)}
                    className="inline-flex items-center gap-1 px-2 py-1 min-h-[30px] rounded-lg text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-card)] border border-transparent hover:border-[#E6E0CE]"
                    aria-label={
                      group.allLocked
                        ? `Buka kunci semua transaksi tanggal ${group.date}`
                        : `Kunci semua transaksi tanggal ${group.date}`
                    }
                  >
                    {group.allLocked ? (
                      <>
                        <Lock className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
                        <span className="text-[var(--accent)]">Terkunci</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3 h-3" aria-hidden="true" />
                        <span>Kunci Hari</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="bg-[var(--surface-card)] rounded-3xl divide-y divide-[#ECE6D6] overflow-hidden">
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
                      <div
                        key={tx.id}
                        className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                          isCorrection
                            ? 'bg-[#E6ECEA]'
                            : 'hover:bg-[#FCF9F2]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          className="flex-1 min-w-0 flex items-center gap-3 text-left"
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
                            className={`w-9 h-9 rounded-xl shrink-0 inline-flex items-center justify-center ${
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
                              <p className="text-sm font-medium text-[var(--ink-primary)] truncate">
                                {tx.title}
                              </p>
                              {isCorrection && (
                                <span className="px-1.5 py-0.5 rounded bg-[#CFD9D6] text-[10px] font-semibold text-[#1F3330] shrink-0">
                                  Koreksi
                                </span>
                              )}
                            </div>
                            {renderTxMeta(tx)}
                          </div>

                          <div className="text-right shrink-0">
                            <p className={`text-sm font-semibold tabular-nums ${amt.toneClass}`}>
                              {amt.text}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            tx.isLocked ? onToggleTxLock(tx.id) : onToggleDateLock(tx.date, !effectiveLocked)
                          }
                          className="w-9 h-9 shrink-0 inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[#F6F3E7]"
                          aria-label={effectiveLocked ? 'Buka kunci transaksi' : 'Kunci transaksi'}
                        >
                          {effectiveLocked ? (
                            <Lock className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                          )}
                        </button>
                      </div>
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
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl border border-[#E6E0CE] bg-[var(--surface-card)] hover:bg-[#FAF6EB] text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--accent)] transition-colors"
            >
              <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buka Mode Tabel untuk Review Penuh</span>
            </button>
          </div>
        </div>
      ) : (
        /* Mode Tabel Flat Spreadsheet */
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden">
          <div className="grid grid-cols-[1fr_54px_92px_34px] items-center px-3 py-2 bg-[#F6FAF9] border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--ink-muted)]">
            <span>Item / Kat</span>
            <span>Akun</span>
            <span className="text-right">Nominal</span>
            <span className="text-center">Sts</span>
          </div>

          <div className="divide-y divide-[#E6E0CE]">
            {groupedByDate.map((group) => {
              const isCollapsed = Boolean(tableCollapsedDates[group.date]);
              return (
                <div key={group.date}>
                  {/* Pemisah Header Tanggal */}
                  <div className="flex items-center justify-between px-3 py-1.5 bg-[#F6F3E7] border-b border-[#E6E0CE]">
                    <button
                      type="button"
                      onClick={() => toggleTableCollapseDate(group.date)}
                      className="flex items-center gap-1.5 text-left min-h-[30px] text-xs font-semibold text-[var(--ink-primary)]"
                      aria-expanded={!isCollapsed}
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                      )}
                      <span>{formatDateHeader(group.date)}</span>
                      <span className="text-[11px] font-normal text-[var(--ink-muted)]">
                        ({group.items.length})
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleDateLock(group.date, !group.allLocked)}
                      className="inline-flex items-center gap-1 px-2 min-h-[28px] rounded text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-card)]"
                      aria-label={
                        group.allLocked
                          ? `Buka kunci tanggal ${group.date}`
                          : `Kunci tanggal ${group.date}`
                      }
                    >
                      {group.allLocked ? (
                        <Lock className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
                      ) : (
                        <Unlock className="w-3 h-3" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {/* Baris Transaksi */}
                  {!isCollapsed && (
                    <div className="divide-y divide-[#ECE6D6]">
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
                                ? 'text-[var(--ink-primary)]'
                                : 'text-[var(--danger)]';

                        return (
                          <div
                            key={tx.id}
                            className={`grid grid-cols-[1fr_54px_92px_34px] items-center px-3 py-2 text-xs ${
                              isCorrection
                                ? 'bg-[#EEF2F0] border-l-[3px] border-[#526965]'
                                : 'hover:bg-[#FCF9F2]'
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
                              <span className="truncate text-[var(--ink-primary)] font-medium">
                                {tx.title}
                              </span>
                              {isCorrection && (
                                <span className="px-1.5 py-0.5 rounded bg-[#D6DFDC] text-[9px] font-semibold text-[#1E312F] shrink-0">
                                  Koreksi
                                </span>
                              )}
                            </button>

                            <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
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
                              className="inline-flex items-center justify-center h-7 w-7 mx-auto rounded hover:bg-[var(--bg-app)]"
                              aria-label={
                                isEffectivelyLocked(tx, manualUnlockedDates)
                                  ? 'Terkunci'
                                  : 'Terbuka'
                              }
                            >
                              {isEffectivelyLocked(tx, manualUnlockedDates) ? (
                                <Lock className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
                              ) : (
                                <Unlock className="w-3 h-3 text-[var(--ink-muted)] opacity-50" aria-hidden="true" />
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
          <div className="sticky bottom-0 bg-[#FAF6EB] border-t border-[#E6E0CE] px-3 py-2.5 flex items-center justify-between text-xs tabular-nums">
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--ink-muted)]">Wallet:</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                Rp{formatNumber(ledger.closingBalance.wallet)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--ink-muted)]">MBank:</span>
              <span className="font-semibold text-[var(--accent)]">
                Rp{formatNumber(ledger.closingBalance.mbank)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
