import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Database,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { getCategoryColor, getCategoryMeta } from '../constants/categories';
import type { ExpenseCategoryCode, LedgerState } from '../types/finance';
import {
  buildRealInsightData,
  getDefaultInsightFocusMonth,
} from '../utils/insightAnalytics';
import { getCurrentMonthKey } from '../utils/ledger';
import { CategoryIcon } from './CategoryIcon';
import { SpendingPaceCard } from './SpendingPaceCard';

const BUDGET_STORAGE_KEY = 'kas_harian_insight_budgets_v1';
const DEFAULT_WARNING_PCT = 80;

const DEFAULT_BUDGET_TARGETS: Record<ExpenseCategoryCode, number> = {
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

interface BudgetPreferences {
  warningPct: number;
  targets: Record<string, number>;
}

function loadBudgetPreferences(): BudgetPreferences {
  const defaultTargets: Record<string, number> = { ...DEFAULT_BUDGET_TARGETS };
  try {
    const raw = localStorage.getItem(BUDGET_STORAGE_KEY);
    if (!raw) return { warningPct: DEFAULT_WARNING_PCT, targets: defaultTargets };
    const parsed = JSON.parse(raw) as Partial<BudgetPreferences>;
    const warningPct =
      typeof parsed.warningPct === 'number' &&
      Number.isFinite(parsed.warningPct) &&
      parsed.warningPct >= 1 &&
      parsed.warningPct <= 100
        ? Math.round(parsed.warningPct)
        : DEFAULT_WARNING_PCT;
    const targets: Record<string, number> = { ...defaultTargets };
    if (parsed.targets && typeof parsed.targets === 'object') {
      for (const [code, val] of Object.entries(parsed.targets)) {
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
          targets[code] = val;
        }
      }
    }
    return { warningPct, targets };
  } catch {
    return { warningPct: DEFAULT_WARNING_PCT, targets: defaultTargets };
  }
}

function saveBudgetPreferences(prefs: BudgetPreferences): void {
  try {
    localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function clampWarningPct(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return DEFAULT_WARNING_PCT;
  const num = Number(digits);
  if (!Number.isFinite(num) || num <= 0) return DEFAULT_WARNING_PCT;
  return Math.min(100, Math.max(1, Math.round(num)));
}

const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

function formatCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const jt = abs / 1_000_000;
    return `${sign}${jt.toFixed(1).replace('.', ',')}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}rb`;
  }
  return `${sign}${abs}`;
}

const SOFT_CARD_CLASS =
  'bg-[var(--surface-card)] rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.06)]';

const SOFT_TILE_CLASS =
  'bg-[var(--surface-card)] rounded-[20px] border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_-10px_rgba(15,23,42,0.06)]';

function getBudgetStatus(
  spent: number,
  budget: number,
  warningPct: number
): {
  label: string;
  barColor: string;
  textClass: string;
} {
  const pct = budget > 0 ? (spent / budget) * 100 : 0;
  if (pct > 100) {
    return {
      label: 'Lewat',
      barColor: '#C45246',
      textClass: 'text-[#A63B30]',
    };
  }
  if (pct >= warningPct) {
    return {
      label: 'Mendekati',
      barColor: '#D97400',
      textClass: 'text-[#9A4D06]',
    };
  }
  return {
    label: 'Aman',
    barColor: '#005C47',
    textClass: 'text-[#005C47]',
  };
}

interface InsightTabProps {
  state: LedgerState;
}

export default function InsightTab({ state }: InsightTabProps) {
  const [focusMonth, setFocusMonth] = useState<string>(() => getDefaultInsightFocusMonth(state));
  const [showAllMerchants, setShowAllMerchants] = useState<boolean>(false);
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);
  const [budgetEditorOpen, setBudgetEditorOpen] = useState<boolean>(false);
  const [budgetPrefs, setBudgetPrefs] = useState<BudgetPreferences>(() =>
    loadBudgetPreferences()
  );

  // Draft string state agar bebas bug loncat/macet saat menghapus & mengetik ulang angka
  const [warningDraft, setWarningDraft] = useState<string>(() =>
    String(loadBudgetPreferences().warningPct)
  );
  const [targetDrafts, setTargetDrafts] = useState<Record<string, string>>(() => {
    const initial = loadBudgetPreferences();
    const drafts: Record<string, string> = {};
    for (const [k, v] of Object.entries(initial.targets)) {
      drafts[k] = String(v);
    }
    return drafts;
  });
  const [budgetSavedNotice, setBudgetSavedNotice] = useState<string>('');

  const barRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const hasInitializedScrollRef = useRef<boolean>(false);
  const prevFocusMonthRef = useRef<string | null>(null);
  const dragStateRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startScrollLeft: 0,
  });

  const handleCarouselMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = carouselRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.pageX - el.offsetLeft,
      startScrollLeft: el.scrollLeft,
    };
  };

  const handleCarouselMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = carouselRef.current;
    if (!el || !dragStateRef.current.active) return;
    const x = e.pageX - el.offsetLeft;
    const walk = x - dragStateRef.current.startX;
    if (Math.abs(walk) > 5) {
      dragStateRef.current.moved = true;
    }
    if (dragStateRef.current.moved) {
      e.preventDefault();
      el.scrollLeft = dragStateRef.current.startScrollLeft - walk;
    }
  };

  const handleCarouselMouseEnd = () => {
    dragStateRef.current.active = false;
  };

  useLayoutEffect(() => {
    const container = carouselRef.current;
    const activeEl = barRefs.current[focusMonth];
    if (!container || !activeEl) return;

    const targetLeft =
      activeEl.offsetLeft - (container.clientWidth - activeEl.offsetWidth) / 2;
    const clampedLeft = Math.max(0, targetLeft);

    if (!hasInitializedScrollRef.current) {
      // Posisi awal langsung ke focusMonth tanpa animasi slide dari kiri
      hasInitializedScrollRef.current = true;
      prevFocusMonthRef.current = focusMonth;
      container.scrollLeft = clampedLeft;
      return;
    }

    if (prevFocusMonthRef.current === focusMonth) return;
    prevFocusMonthRef.current = focusMonth;
    container.scrollTo({ left: clampedLeft, behavior: 'smooth' });
  }, [focusMonth]);

  const data = useMemo(
    () => buildRealInsightData(state, focusMonth),
    [state, focusMonth]
  );

  const focusLabel = data.focusMonthLabel;
  const isEmptyFocusMonth = !data.hasAnyTransactions;

  const maxBarValue = Math.max(
    1,
    ...data.monthlyFlows.flatMap((m) => [m.income, m.expense, Math.abs(m.net)])
  );
  const latestFlow =
    data.monthlyFlows.find((m) => m.monthKey === focusMonth) ??
    data.monthlyFlows[data.monthlyFlows.length - 1];
  const patternTotal = data.dayPattern.weekdayTotal + data.dayPattern.weekendTotal;
  const weekdayPct =
    patternTotal > 0 ? Math.round((data.dayPattern.weekdayTotal / patternTotal) * 100) : 0;
  const weekendPct = patternTotal > 0 ? 100 - weekdayPct : 0;
  const visibleMerchants = showAllMerchants ? data.topMerchants : data.topMerchants.slice(0, 3);

  const handleToggleBudgetEditor = () => {
    setBudgetEditorOpen((prev) => {
      const nextOpen = !prev;
      if (nextOpen) {
        setWarningDraft(String(budgetPrefs.warningPct));
        const nextDrafts: Record<string, string> = {};
        for (const item of data.softBudgets) {
          nextDrafts[item.code] = String(budgetPrefs.targets[item.code] ?? item.budget);
        }
        setTargetDrafts(nextDrafts);
        setBudgetSavedNotice('');
      }
      return nextOpen;
    });
  };

  const commitBudgetPrefs = (nextPrefs: BudgetPreferences, notice?: string) => {
    setBudgetPrefs(nextPrefs);
    saveBudgetPreferences(nextPrefs);
    setWarningDraft(String(nextPrefs.warningPct));
    const syncedDrafts: Record<string, string> = {};
    for (const [k, v] of Object.entries(nextPrefs.targets)) {
      syncedDrafts[k] = String(v);
    }
    setTargetDrafts(syncedDrafts);
    if (notice) setBudgetSavedNotice(notice);
  };

  const handleWarningBlur = () => {
    const validPct = clampWarningPct(warningDraft);
    commitBudgetPrefs({
      ...budgetPrefs,
      warningPct: validPct,
    });
  };

  const handleTargetBlur = (code: ExpenseCategoryCode) => {
    const digits = (targetDrafts[code] ?? '').replace(/\D/g, '');
    const nextVal = digits ? Number(digits) : 0;
    const validVal = Number.isFinite(nextVal) && nextVal >= 0 ? nextVal : 0;
    commitBudgetPrefs({
      ...budgetPrefs,
      targets: {
        ...budgetPrefs.targets,
        [code]: validVal,
      },
    });
  };

  const handleSaveAllBudgets = (e: React.FormEvent) => {
    e.preventDefault();
    const validPct = clampWarningPct(warningDraft);
    const nextTargets: Record<string, number> = { ...budgetPrefs.targets };
    for (const item of data.softBudgets) {
      const digits = (targetDrafts[item.code] ?? '').replace(/\D/g, '');
      const val = digits ? Number(digits) : 0;
      nextTargets[item.code] = Number.isFinite(val) && val >= 0 ? val : 0;
    }
    commitBudgetPrefs(
      { warningPct: validPct, targets: nextTargets },
      'Target & threshold berhasil disimpan.'
    );
  };

  const handleResetBudgets = () => {
    commitBudgetPrefs(
      { warningPct: DEFAULT_WARNING_PCT, targets: { ...DEFAULT_BUDGET_TARGETS } },
      'Dikembalikan ke target default.'
    );
  };

  const handleSelectBar = (monthKey?: string) => {
    if (dragStateRef.current.moved) {
      dragStateRef.current.moved = false;
      return;
    }
    if (monthKey) {
      setFocusMonth(monthKey);
      setShowAllMerchants(false);
    }
  };

  const latestNetPositive = latestFlow.net >= 0;

  // Hitung Estimasi Runway khusus untuk focusMonth
  const monthlyRunway = useMemo(() => {
    const [yStr, mStr] = focusMonth.split('-');
    const daysInMonth = new Date(Number(yStr), Number(mStr), 0).getDate();
    const currentKey = getCurrentMonthKey();
    const todayDate = new Date().getDate();

    const elapsedDays =
      focusMonth === currentKey
        ? Math.max(1, Math.min(todayDate, daysInMonth))
        : daysInMonth;
    const remainingCalendarDays =
      focusMonth === currentKey
        ? Math.max(0, daysInMonth - todayDate)
        : focusMonth > currentKey
          ? daysInMonth
          : 0;

    const realExpenseNonSlh = data.softBudgets.reduce((sum, item) => sum + item.spent, 0);
    const totalBudgetTarget = data.softBudgets.reduce(
      (sum, item) => sum + (budgetPrefs.targets[item.code] ?? item.budget),
      0
    );

    const useBudgetBasis = totalBudgetTarget > 0;
    const buffer = useBudgetBasis
      ? totalBudgetTarget - realExpenseNonSlh
      : Math.max(0, latestFlow.net);
    const basisLabel = useBudgetBasis ? 'Basis: Sisa budget bulan' : 'Basis: Arus bersih bulan';

    const burnRate = realExpenseNonSlh > 0 ? Math.round(realExpenseNonSlh / elapsedDays) : 0;
    const isDeficit = buffer < 0 || (useBudgetBasis && totalBudgetTarget > 0 && buffer <= 0);
    const runwayDays = isDeficit
      ? 0
      : burnRate > 0
        ? Math.max(0, Math.floor(buffer / burnRate))
        : null;

    const statusText = isDeficit
      ? '0 hari · Defisit bulan ini'
      : runwayDays !== null
        ? `~${runwayDays} hari`
        : 'Aman (Rp0 keluar)';

    return {
      buffer,
      burnRate,
      remainingCalendarDays,
      daysInMonth,
      isPastMonth: focusMonth < currentKey,
      basisLabel,
      isDeficit,
      statusText,
    };
  }, [focusMonth, data.softBudgets, budgetPrefs.targets, latestFlow.net]);

  return (
    <div className="space-y-3.5 pb-6">
      {/* Header Dashboard (bersih tanpa tombol Sample) */}
      <header className="pt-0.5 px-0.5">
        <h1 className="text-lg font-bold tracking-[-0.02em] text-[var(--ink-primary)] truncate">
          Insight
        </h1>
        <p className="text-[11px] text-[var(--ink-muted)] truncate">{data.periodLabel}</p>
      </header>

      {/* 1. Hero Bento: Arus Bersih + Carousel Geser Bulan */}
      <section
        aria-label="Hero tren arus kas multi-bulan"
        className="bg-[#005C47] text-white rounded-[24px] p-4 space-y-3 shadow-[0_1px_2px_rgba(0,92,71,0.12),0_10px_24px_-14px_rgba(0,92,71,0.45)]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-white/80">
              Arus Bersih · {focusLabel}
            </p>
            <p
              className={`mt-0.5 text-2xl font-bold tracking-tight tabular-nums truncate ${
                latestNetPositive ? 'text-white' : 'text-[#FFD7CF]'
              }`}
            >
              {latestNetPositive ? `+${idr.format(latestFlow.net)}` : idr.format(latestFlow.net)}
            </p>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-white/15 text-[10px] font-semibold text-white whitespace-nowrap shrink-0 tabular-nums">
            {data.monthlyFlows.length} Bln · Geser
          </span>
        </div>

        {/* Carousel Horizontal Bar Chart Multi-Bulan (CSS scroll-snap + touch-pan-x + hidden scrollbar + drag desktop) */}
        <div
          ref={carouselRef}
          onMouseDown={handleCarouselMouseDown}
          onMouseMove={handleCarouselMouseMove}
          onMouseUp={handleCarouselMouseEnd}
          onMouseLeave={handleCarouselMouseEnd}
          onDragStart={(e) => e.preventDefault()}
          className="no-scrollbar flex items-end gap-2 pt-1 pb-1 overflow-x-auto snap-x snap-mandatory scroll-px-2 touch-pan-x overscroll-x-contain cursor-grab active:cursor-grabbing select-none"
          style={{ WebkitOverflowScrolling: 'touch' }}
          role="listbox"
          aria-label="Pilih bulan fokus pada grafik arus kas"
        >
          {data.monthlyFlows.map((item) => {
            const incH =
              item.income > 0 ? Math.max(10, Math.round((item.income / maxBarValue) * 100)) : 4;
            const expH =
              item.expense > 0 ? Math.max(10, Math.round((item.expense / maxBarValue) * 100)) : 4;
            const isActive = item.monthKey === focusMonth;
            const key = item.monthKey ?? item.month;
            const shortYear = item.monthKey ? `'${item.monthKey.slice(2, 4)}` : '';

            return (
              <button
                key={key}
                ref={(el) => {
                  if (item.monthKey) barRefs.current[item.monthKey] = el;
                }}
                type="button"
                role="option"
                aria-selected={isActive}
                onClick={() => handleSelectBar(item.monthKey)}
                aria-label={`Pilih bulan fokus ${item.month} ${shortYear}`}
                className={`snap-center shrink-0 w-[23%] min-w-[68px] flex flex-col items-center gap-1 rounded-xl py-1.5 px-1 transition-colors ${
                  isActive ? 'bg-white/15' : 'hover:bg-white/10'
                }`}
              >
                <div className="w-full h-16 flex items-end justify-center gap-1 px-0.5">
                  <div
                    className={`flex-1 rounded-t ${isActive ? 'bg-[#E0F354]' : 'bg-[#E0F354]/50'}`}
                    style={{ height: `${incH}%` }}
                  />
                  <div
                    className={`flex-1 rounded-t ${isActive ? 'bg-white' : 'bg-white/35'}`}
                    style={{ height: `${expH}%` }}
                  />
                </div>
                <span
                  className={`text-[10px] font-semibold whitespace-nowrap ${
                    isActive ? 'text-[#E0F354]' : 'text-white/80'
                  }`}
                >
                  {item.month}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {isEmptyFocusMonth ? (
        <section className={`${SOFT_CARD_CLASS} p-6 text-center space-y-2.5`}>
          <div className="w-10 h-10 rounded-xl bg-[#008C8D]/10 text-[#008C8D] inline-flex items-center justify-center mx-auto">
            <Database className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-bold text-[var(--ink-primary)]">
            Belum ada transaksi di {focusLabel}
          </h2>
          <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
            Geser grafik di atas atau tap bulan untuk memilih periode lain, atau catat transaksi di tab <strong>Harian</strong>.
          </p>
          <button
            type="button"
            onClick={() => setFocusMonth(getDefaultInsightFocusMonth(state))}
            className="mt-1 px-4 h-9 rounded-full bg-[#ECFDF3] text-xs font-semibold text-[#005C47]"
          >
            Ke Bulan Terbaru
          </button>
        </section>
      ) : (
        <>
          {/* 2. Ringkasan Pemasukan & Pengeluaran (terikat focusMonth) */}
          <section
            aria-label={`Ringkasan arus kas ${focusLabel}`}
            className="grid grid-cols-2 gap-2.5"
          >
            <div className={`${SOFT_TILE_CLASS} p-3.5 min-w-0`}>
              <p className="text-[11px] font-medium text-[var(--ink-muted)] truncate">
                Pemasukan
              </p>
              <p className="mt-1 text-base font-bold text-[#005C47] tabular-nums break-words">
                {idr.format(latestFlow.income)}
              </p>
            </div>
            <div className={`${SOFT_TILE_CLASS} p-3.5 min-w-0`}>
              <p className="text-[11px] font-medium text-[var(--ink-muted)] truncate">
                Pengeluaran
              </p>
              <p className="mt-1 text-base font-bold text-[#C45246] tabular-nums break-words">
                {idr.format(latestFlow.expense)}
              </p>
            </div>
          </section>

          {/* Koreksi Saldo (Slh) terpisah di luar Total keluar */}
          {data.advanced.slhCount > 0 && (
            <section
              aria-label={`Ringkasan koreksi saldo ${focusLabel}`}
              className="bg-[#E6ECEA] rounded-[20px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[#1F3330]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2 py-0.5 rounded-full bg-[#CFD9D6] text-[10px] font-semibold text-[#1F3330] shrink-0">
                  Koreksi
                </span>
                <span className="text-[11px] font-medium truncate">
                  {data.advanced.slhCount} item · di luar Total keluar
                </span>
              </div>
              <span className="font-semibold text-[#495D5A] tabular-nums shrink-0">
                {data.advanced.slhNet > 0
                  ? `+${idr.format(data.advanced.slhNet)}`
                  : idr.format(data.advanced.slhNet)}
              </span>
            </section>
          )}

          {/* Tabungan / Alokasi Target (di luar Total keluar) */}
          {data.tabunganCount > 0 && (
            <section
              aria-label={`Ringkasan tabungan ${focusLabel}`}
              className="bg-[#ECFDF3] rounded-[20px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[#005C47]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2 py-0.5 rounded-full bg-[#D5F5E3] text-[10px] font-semibold text-[#005C47] shrink-0">
                  Tabungan
                </span>
                <span className="text-[11px] font-medium truncate">
                  {data.tabunganCount} item · di luar Total keluar
                </span>
              </div>
              <span className="font-semibold text-[#005C47] tabular-nums shrink-0">
                {idr.format(data.tabunganTotal)}
              </span>
            </section>
          )}

          {/* 3. Pengeluaran per Kategori (Donut / Ring Chart SVG ringan + legenda) */}
          <section
            aria-label={`Pengeluaran per kategori ${focusLabel}`}
            className={`${SOFT_CARD_CLASS} p-4 space-y-3`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[var(--ink-primary)]">
                Pengeluaran per Kategori
              </h2>
              <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                {focusLabel}
              </span>
            </div>

            {(() => {
              const totalSpend = data.softBudgets.reduce((sum, item) => sum + item.spent, 0);
              const radius = 44;
              const circumference = 2 * Math.PI * radius;
              const sorted = [...data.softBudgets].sort((a, b) => b.spent - a.spent);
              let cumulativeOffset = 0;

              return (
                <div className="flex items-center gap-4 min-w-0">
                  <div className="relative w-28 h-28 shrink-0">
                    <svg
                      viewBox="0 0 120 120"
                      className="w-full h-full -rotate-90"
                      role="img"
                      aria-label={`Donut pengeluaran per kategori total ${idr.format(totalSpend)}`}
                    >
                      <circle
                        cx="60"
                        cy="60"
                        r={radius}
                        fill="none"
                        stroke="#ECE6D6"
                        strokeWidth="16"
                      />
                      {totalSpend > 0 &&
                        sorted
                          .filter((item) => item.spent > 0)
                          .map((item) => {
                            const token = getCategoryColor(item.code);
                            const fraction = item.spent / totalSpend;
                            const dashLength = fraction * circumference;
                            const dashOffset = -cumulativeOffset;
                            cumulativeOffset += dashLength;
                            return (
                              <circle
                                key={item.code}
                                cx="60"
                                cy="60"
                                r={radius}
                                fill="none"
                                stroke={token.barColor}
                                strokeWidth="16"
                                strokeDasharray={`${dashLength} ${circumference}`}
                                strokeDashoffset={dashOffset}
                              />
                            );
                          })}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                      <span className="text-[9px] font-semibold text-[var(--ink-muted)] uppercase">
                        Total
                      </span>
                      <span className="text-xs font-bold text-[var(--ink-primary)] tabular-nums">
                        {formatCompact(totalSpend)}
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    {sorted.map((item) => {
                      const meta = getCategoryMeta(item.code);
                      const token = getCategoryColor(item.code);
                      const pct =
                        totalSpend > 0 ? Math.round((item.spent / totalSpend) * 100) : 0;
                      return (
                        <div
                          key={item.code}
                          className="flex items-center justify-between gap-2 text-[11px] min-w-0"
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: token.barColor }}
                              aria-hidden="true"
                            />
                            <span className="font-medium text-[var(--ink-primary)] truncate">
                              {meta.shortLabel}
                            </span>
                            <span className="text-[10px] text-[var(--ink-muted)] tabular-nums shrink-0">
                              {pct}%
                            </span>
                          </span>
                          <span className="font-semibold text-[var(--ink-primary)] tabular-nums shrink-0">
                            {formatCompact(item.spent)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </section>

          {/* 3b. Laju Pengeluaran (Cumulative Spending Pace MoM) */}
          <SpendingPaceCard
            transactions={state.transactions}
            focusMonth={focusMonth}
            focusLabel={focusLabel}
          />

          {/* 4. Pola Hari: Weekday vs Weekend (tanpa bar panjang di bawah) */}
          <section
            aria-label="Pola hari weekday vs weekend"
            className={`${SOFT_CARD_CLASS} p-4 space-y-2.5`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[var(--ink-primary)]">Pola Hari</h2>
              <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                {focusLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 tabular-nums">
              <div className="rounded-2xl bg-[#F4F7F6] p-3 min-w-0">
                <p className="text-[10px] font-semibold text-[var(--ink-muted)]">
                  Weekday · {weekdayPct}%
                </p>
                <p className="mt-0.5 text-sm font-bold text-[var(--ink-primary)] truncate">
                  {idr.format(data.dayPattern.weekdayAvg)}/hr
                </p>
              </div>
              <div className="rounded-2xl bg-[#F4F7F6] p-3 min-w-0 text-right">
                <p className="text-[10px] font-semibold text-[var(--ink-muted)]">
                  Weekend · {weekendPct}%
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#C45246] truncate">
                  {idr.format(data.dayPattern.weekendAvg)}/hr
                </p>
              </div>
            </div>
          </section>

          {/* 5. Top Merchant */}
          <section
            aria-label="Top merchant"
            className={`${SOFT_CARD_CLASS} p-4 space-y-3`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[var(--ink-primary)]">Top Merchant</h2>
                <p className="text-[11px] text-[var(--ink-muted)]">{focusLabel}</p>
              </div>
              {data.topMerchants.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllMerchants((prev) => !prev)}
                  className="px-3 h-7 rounded-full bg-[#F4F7F6] text-[11px] font-semibold text-[#005C47] whitespace-nowrap shrink-0"
                >
                  {showAllMerchants ? 'Ringkas' : 'Lihat semua'}
                </button>
              )}
            </div>

            {visibleMerchants.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] py-2">
                Belum ada pengeluaran tercatat pada {focusLabel}.
              </p>
            ) : (
              <div className="divide-y divide-[#ECE6D6]">
                {visibleMerchants.map((merchant) => {
                  const meta = getCategoryMeta(merchant.category);
                  const token = getCategoryColor(merchant.category);
                  return (
                    <div
                      key={merchant.name}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          style={{ backgroundColor: token.softBg, color: token.softText }}
                          className="w-8 h-8 rounded-xl shrink-0 inline-flex items-center justify-center"
                        >
                          <CategoryIcon
                            type="expense"
                            category={merchant.category}
                            className="w-4 h-4"
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--ink-primary)] truncate">
                            {merchant.name}
                          </p>
                          <p className="text-[10px] text-[var(--ink-muted)] truncate">
                            {meta.shortLabel} · {merchant.count} transaksi
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[var(--ink-primary)] tabular-nums shrink-0">
                        {idr.format(merchant.total)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 6. Grid Budget Kategori (2 kolom) + Atur Target & Threshold */}
          <section
            aria-label="Budget kategori"
            className={`${SOFT_CARD_CLASS} p-4 space-y-3`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[var(--ink-primary)] truncate">
                  Budget Kategori
                </h2>
                <p className="text-[11px] text-[var(--ink-muted)] tabular-nums truncate">
                  {focusLabel} · batas warning {budgetPrefs.warningPct}%
                </p>
              </div>
              <button
                type="button"
                aria-expanded={budgetEditorOpen}
                onClick={handleToggleBudgetEditor}
                className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  budgetEditorOpen
                    ? 'bg-[#005C47] text-white'
                    : 'bg-[#F4F7F6] text-[#142323] hover:bg-[#ECFDF3] hover:text-[#005C47]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Atur Target</span>
              </button>
            </div>

            {budgetEditorOpen && (
              <form
                onSubmit={handleSaveAllBudgets}
                className="rounded-2xl bg-[#F4F7F6] p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="warning-threshold-input"
                    className="text-[11px] font-semibold text-[var(--ink-primary)]"
                  >
                    Batas Warning (1–100%)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="warning-threshold-input"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={warningDraft}
                      onChange={(e) => {
                        setWarningDraft(e.target.value.replace(/\D/g, ''));
                        if (budgetSavedNotice) setBudgetSavedNotice('');
                      }}
                      onBlur={handleWarningBlur}
                      placeholder="80"
                      className="w-16 h-8 px-2.5 rounded-full bg-white border border-[#005C47]/15 text-[16px] font-bold text-center text-[var(--ink-primary)] tabular-nums focus:outline-none focus:border-[#005C47]/45 focus:ring-2 focus:ring-[#005C47]/15"
                    />
                    <span className="text-xs font-semibold text-[var(--ink-muted)]">%</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1.5">
                  {data.softBudgets.map((item) => {
                    const meta = getCategoryMeta(item.code);
                    const draftVal =
                      targetDrafts[item.code] ??
                      String(budgetPrefs.targets[item.code] ?? item.budget);
                    return (
                      <div key={item.code} className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`budget-target-${item.code}`}
                          className="text-xs font-medium text-[var(--ink-primary)] truncate"
                        >
                          {meta.shortLabel}
                        </label>
                        <input
                          id={`budget-target-${item.code}`}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          value={draftVal}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '');
                            setTargetDrafts((prev) => ({ ...prev, [item.code]: digits }));
                            if (budgetSavedNotice) setBudgetSavedNotice('');
                          }}
                          onBlur={() => handleTargetBlur(item.code)}
                          className="w-32 h-8 px-3 rounded-full bg-white border border-[#005C47]/15 text-[16px] font-semibold text-right text-[var(--ink-primary)] tabular-nums focus:outline-none focus:border-[#005C47]/45 focus:ring-2 focus:ring-[#005C47]/15"
                        />
                      </div>
                    );
                  })}
                </div>

                {budgetSavedNotice && (
                  <p role="status" className="text-[11px] font-semibold text-[#005C47]">
                    {budgetSavedNotice}
                  </p>
                )}

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handleResetBudgets}
                    className="px-3.5 h-9 rounded-full bg-white border border-[rgba(17,24,39,0.08)] text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] shrink-0"
                  >
                    Default
                  </button>
                  <button
                    type="submit"
                    className="flex-1 h-9 rounded-full bg-[#005C47] text-white text-xs font-semibold hover:bg-[#004A39] active:scale-[0.98] transition-colors"
                  >
                    Simpan Target
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              {data.softBudgets.map((item) => {
                const meta = getCategoryMeta(item.code);
                const targetVal = budgetPrefs.targets[item.code] ?? item.budget;
                const status = getBudgetStatus(item.spent, targetVal, budgetPrefs.warningPct);
                const exactPct = targetVal > 0 ? (item.spent / targetVal) * 100 : 0;
                const pct = Math.min(100, Math.round(exactPct));
                const realPct = Math.round(exactPct);
                return (
                  <div
                    key={item.code}
                    className="rounded-2xl bg-[#F4F7F6] p-3 space-y-2 min-w-0"
                  >
                    <div className="flex items-baseline justify-between gap-1.5 min-w-0">
                      <span className="text-[12px] font-semibold text-[#142323] truncate">
                        {meta.shortLabel}
                      </span>
                      <span
                        className={`text-[11px] font-bold tabular-nums shrink-0 ${status.textClass}`}
                      >
                        {realPct}%
                      </span>
                    </div>
                    <div className="relative h-1.5 rounded-full bg-white overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: status.barColor }}
                      />
                      {/* Penanda visual batas warning (skala 0–100%) */}
                      <span
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 w-px bg-[#142323]/40"
                        style={{ left: `${budgetPrefs.warningPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[10px] min-w-0">
                      <span className="text-[#4B5D5C] font-medium tabular-nums truncate">
                        {formatCompact(item.spent)} / {formatCompact(targetVal)}
                      </span>
                      <span className={`font-semibold shrink-0 ${status.textClass}`}>
                        {status.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 7. Mode Lanjutan (collapsible) */}
          <section className="bg-[#E6ECEA] rounded-[24px] overflow-hidden">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((prev) => !prev)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className="w-4 h-4 text-[#152422] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="text-xs font-bold text-[#152422] truncate">
                    Mode Lanjutan · {focusLabel}
                  </h2>
                  <p className="text-[11px] font-medium text-[#2C403D] truncate">
                    Audit selisih kas (Slh) & estimasi runway saldo
                  </p>
                </div>
              </div>
              {advancedOpen ? (
                <ChevronUp className="w-4 h-4 text-[#152422] shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#152422] shrink-0" aria-hidden="true" />
              )}
            </button>

            {advancedOpen && (
              <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-2.5 tabular-nums">
                <div className="rounded-2xl bg-white p-3.5 min-w-0 space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#2C403D]">Audit Selisih (Slh)</p>
                  <p className="text-sm font-bold text-[#142323] truncate">
                    {idr.format(data.advanced.slhNet)}
                  </p>
                  <p className="text-[11px] font-medium text-[#2F4340] leading-relaxed">
                    {data.advanced.slhCount} item · {data.advanced.lastCheckDate}
                  </p>
                </div>

                <div className="rounded-2xl bg-white p-3.5 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="text-[11px] font-semibold text-[#2C403D]">Estimasi Runway</p>
                    {monthlyRunway.isPastMonth && (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#E6ECEA] text-[9px] font-bold text-[#152422] whitespace-nowrap">
                        Periode selesai
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-xs font-bold leading-relaxed ${
                      monthlyRunway.isDeficit ? 'text-[#A63B30]' : 'text-[#005C47]'
                    }`}
                  >
                    {monthlyRunway.statusText}
                  </p>
                  <p className="text-[11px] font-medium text-[#2F4340] leading-relaxed">
                    {monthlyRunway.isPastMonth
                      ? `Total ${monthlyRunway.daysInMonth} hari kalender`
                      : `Sisa kalender: ${monthlyRunway.remainingCalendarDays} hr`}
                  </p>
                  <p className="text-[10px] font-semibold text-[#2F4340] leading-relaxed">
                    {monthlyRunway.basisLabel} · {formatCompact(monthlyRunway.burnRate)}/hr
                  </p>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
