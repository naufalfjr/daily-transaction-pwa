import { useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Database,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { getCategoryColor, getCategoryMeta } from '../constants/categories';
import { INSIGHT_SAMPLE_DATA } from '../data/insightSampleData';
import type { ExpenseCategoryCode } from '../types/finance';
import { CategoryIcon } from './CategoryIcon';

const BUDGET_STORAGE_KEY = 'kas_harian_insight_budgets_v1';

interface BudgetPreferences {
  warningPct: number;
  targets: Record<string, number>;
}

const DEFAULT_WARNING_PCT = 80;

function loadBudgetPreferences(): BudgetPreferences {
  const defaultTargets: Record<string, number> = {};
  for (const b of INSIGHT_SAMPLE_DATA.softBudgets) {
    defaultTargets[b.code] = b.budget;
  }
  try {
    const raw = localStorage.getItem(BUDGET_STORAGE_KEY);
    if (!raw) return { warningPct: DEFAULT_WARNING_PCT, targets: defaultTargets };
    const parsed = JSON.parse(raw) as Partial<BudgetPreferences>;
    const warningPct =
      typeof parsed.warningPct === 'number' &&
      Number.isFinite(parsed.warningPct) &&
      parsed.warningPct >= 10 &&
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

function getBudgetStatus(
  spent: number,
  budget: number,
  warningPct: number
): {
  label: string;
  barColor: string;
  badgeClass: string;
} {
  const pct = budget > 0 ? (spent / budget) * 100 : 0;
  if (pct > 100) {
    return {
      label: 'Lewat',
      barColor: '#C45246',
      badgeClass: 'bg-[#FCEFEB] text-[#A63B30]',
    };
  }
  if (pct >= warningPct) {
    return {
      label: 'Mendekati',
      barColor: '#D97400',
      badgeClass: 'bg-[#F6E6D2] text-[#7A3F06]',
    };
  }
  return {
    label: 'Aman',
    barColor: '#005C47',
    badgeClass: 'bg-[#DDF1EB] text-[#005C47]',
  };
}

export default function InsightTab() {
  const [sampleLoaded, setSampleLoaded] = useState<boolean>(false);
  const [showAllMerchants, setShowAllMerchants] = useState<boolean>(false);
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);
  const [budgetEditorOpen, setBudgetEditorOpen] = useState<boolean>(false);
  const [budgetPrefs, setBudgetPrefs] = useState<BudgetPreferences>(() =>
    loadBudgetPreferences()
  );

  const data = INSIGHT_SAMPLE_DATA;
  const maxBarValue = Math.max(
    ...data.monthlyFlows.flatMap((m) => [m.income, m.expense, Math.abs(m.net)])
  );
  const latestMonth = data.monthlyFlows[data.monthlyFlows.length - 1];
  const patternTotal = data.dayPattern.weekdayTotal + data.dayPattern.weekendTotal;
  const weekdayPct =
    patternTotal > 0 ? Math.round((data.dayPattern.weekdayTotal / patternTotal) * 100) : 0;
  const weekendPct = patternTotal > 0 ? 100 - weekdayPct : 0;
  const visibleMerchants = showAllMerchants ? data.topMerchants : data.topMerchants.slice(0, 3);

  const handleUpdateWarningPct = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    const num = Math.min(100, Math.max(10, Number(digits) || DEFAULT_WARNING_PCT));
    setBudgetPrefs((prev) => {
      const next = { ...prev, warningPct: num };
      saveBudgetPreferences(next);
      return next;
    });
  };

  const handleUpdateTarget = (code: ExpenseCategoryCode, raw: string) => {
    const digits = raw.replace(/\D/g, '');
    const num = Number(digits) || 0;
    setBudgetPrefs((prev) => {
      const next = {
        ...prev,
        targets: {
          ...prev.targets,
          [code]: num,
        },
      };
      saveBudgetPreferences(next);
      return next;
    });
  };

  const handleResetBudgets = () => {
    const defaultTargets: Record<string, number> = {};
    for (const b of data.softBudgets) {
      defaultTargets[b.code] = b.budget;
    }
    const next = { warningPct: DEFAULT_WARNING_PCT, targets: defaultTargets };
    setBudgetPrefs(next);
    saveBudgetPreferences(next);
  };

  return (
    <div className="space-y-3.5 pb-6">
      {/* Header Dashboard */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-[var(--ink-primary)] truncate">Insight</h1>
            <span className="px-2 py-0.5 rounded-full bg-[#E0F354] text-[10px] font-bold text-[#142219] shrink-0">
              Preview
            </span>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)] truncate">
            {sampleLoaded ? data.periodLabel : 'Data sample terisolasi dari ledger utama'}
          </p>
        </div>

        {sampleLoaded && (
          <button
            type="button"
            onClick={() => {
              setSampleLoaded(false);
              setAdvancedOpen(false);
              setShowAllMerchants(false);
              setBudgetEditorOpen(false);
            }}
            className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-xl bg-[var(--surface-card)] text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        )}
      </header>

      {!sampleLoaded ? (
        <section className="bg-[var(--surface-card)] rounded-3xl p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#008C8D]/12 text-[#008C8D] inline-flex items-center justify-center mx-auto">
            <Database className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Mode Preview Dashboard
            </h2>
            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
              Lihat ringkasan arus kas multi-bulan, pola hari, top merchant, budget lunak, dan audit lanjutan tanpa menyentuh data asli di{' '}
              <code className="text-[11px]">localStorage</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSampleLoaded(true)}
            className="w-full min-h-[46px] rounded-2xl text-sm font-semibold btn-matcha-tactile"
          >
            Muat Sample Data
          </button>
        </section>
      ) : (
        <>
          {/* 1. Hero Bento: Arus Bersih + Tren Multi-Bulan & Kategori Naik/Turun (Varian B) */}
          <section
            aria-label="Hero tren arus kas multi-bulan"
            className="bg-[#005C47] text-white rounded-3xl p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-white/80">
                  Arus Bersih · {latestMonth.month} 2026
                </p>
                <p className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums truncate">
                  +{idr.format(latestMonth.net)}
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-[#E0F354] text-[10px] font-bold text-[#142219] shrink-0">
                Tren 4 Bln
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-1">
              {data.monthlyFlows.map((item) => {
                const incH = Math.max(12, Math.round((item.income / maxBarValue) * 100));
                const expH = Math.max(12, Math.round((item.expense / maxBarValue) * 100));
                return (
                  <div key={item.month} className="flex flex-col items-center gap-1 min-w-0">
                    <div className="w-full h-16 flex items-end justify-center gap-1 px-1">
                      <div
                        className="flex-1 rounded-t bg-[#E0F354]"
                        style={{ height: `${incH}%` }}
                        title={`Masuk ${idr.format(item.income)}`}
                      />
                      <div
                        className="flex-1 rounded-t bg-white/40"
                        style={{ height: `${expH}%` }}
                        title={`Keluar ${idr.format(item.expense)}`}
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-white/90">{item.month}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/15">
              {data.risingCategories.map((trend) => {
                const meta = getCategoryMeta(trend.code);
                const isUp = trend.deltaPct > 0;
                return (
                  <span
                    key={trend.code}
                    className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
                      isUp ? 'bg-[#C45246] text-white' : 'bg-white/15 text-white'
                    }`}
                  >
                    {isUp ? (
                      <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                    )}
                    <span>{meta.shortLabel}</span>
                    <span>{isUp ? `+${trend.deltaPct}%` : `${trend.deltaPct}%`}</span>
                  </span>
                );
              })}
            </div>
          </section>

          {/* 2. Pola Hari: Weekday vs Weekend (Varian B) */}
          <section
            aria-label="Pola hari weekday vs weekend"
            className="bg-[var(--surface-card)] rounded-3xl p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[var(--ink-primary)]">Pola Hari</h2>
              <span className="text-[11px] text-[var(--ink-muted)]">Rata-rata harian</span>
            </div>

            <div className="grid grid-cols-2 gap-3 tabular-nums">
              <div className="rounded-2xl bg-[var(--bg-app)] p-3 min-w-0">
                <p className="text-[10px] font-semibold text-[var(--ink-muted)]">
                  Weekday ({weekdayPct}%)
                </p>
                <p className="mt-0.5 text-sm font-bold text-[var(--ink-primary)] truncate">
                  {idr.format(data.dayPattern.weekdayAvg)}/hr
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-app)] p-3 min-w-0 text-right">
                <p className="text-[10px] font-semibold text-[var(--ink-muted)]">
                  Weekend ({weekendPct}%)
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#C45246] truncate">
                  {idr.format(data.dayPattern.weekendAvg)}/hr
                </p>
              </div>
            </div>

            <div
              className="h-2.5 w-full rounded-full bg-[#ECE6D6] overflow-hidden flex gap-0.5"
              role="img"
              aria-label={`Porsi weekday ${weekdayPct}% dan weekend ${weekendPct}%`}
            >
              <div className="h-full bg-[#008C8D]" style={{ width: `${weekdayPct}%` }} />
              <div className="h-full bg-[#D97400]" style={{ width: `${weekendPct}%` }} />
            </div>
          </section>

          {/* 3. Top Merchant: list penuh bergaya Varian A (default 3 + toggle Lihat semua) */}
          <section
            aria-label="Top merchant"
            className="bg-[var(--surface-card)] rounded-3xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[var(--ink-primary)]">Top Merchant</h2>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Pengeluaran paling sering bulan ini
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllMerchants((prev) => !prev)}
                className="px-2.5 min-h-[30px] rounded-xl bg-[var(--bg-app)] text-[11px] font-semibold text-[#008C8D] whitespace-nowrap shrink-0"
              >
                {showAllMerchants ? 'Ringkas' : 'Lihat semua'}
              </button>
            </div>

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
          </section>

          {/* 4. Grid Budget Kategori (2 kolom) + kontrol Atur Target & Threshold */}
          <section
            aria-label="Budget kategori"
            className="bg-[var(--surface-card)] rounded-3xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[var(--ink-primary)]">Budget Kategori</h2>
                <p className="text-[10px] text-[var(--ink-muted)]">
                  Aman &lt;{budgetPrefs.warningPct}% · Mendekati {budgetPrefs.warningPct}–100% · Lewat &gt;100%
                </p>
              </div>
              <button
                type="button"
                aria-expanded={budgetEditorOpen}
                onClick={() => setBudgetEditorOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  budgetEditorOpen
                    ? 'bg-[#008C8D] text-white'
                    : 'bg-[var(--bg-app)] text-[var(--ink-primary)]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Atur Target</span>
              </button>
            </div>

            {budgetEditorOpen && (
              <div className="rounded-2xl bg-[var(--bg-app)] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="warning-threshold-input"
                    className="text-[11px] font-semibold text-[var(--ink-primary)]"
                  >
                    Batas Warning (%)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="warning-threshold-input"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={String(budgetPrefs.warningPct)}
                      onChange={(e) => handleUpdateWarningPct(e.target.value)}
                      className="w-16 px-2.5 py-1.5 rounded-xl bg-white text-[16px] font-bold text-center text-[var(--ink-primary)] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#008C8D]/40"
                    />
                    <span className="text-xs font-semibold text-[var(--ink-muted)]">%</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1.5">
                  {data.softBudgets.map((item) => {
                    const meta = getCategoryMeta(item.code);
                    const targetVal = budgetPrefs.targets[item.code] ?? item.budget;
                    return (
                      <div
                        key={item.code}
                        className="flex items-center justify-between gap-2"
                      >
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
                          value={String(targetVal)}
                          onChange={(e) => handleUpdateTarget(item.code, e.target.value)}
                          className="w-32 px-2.5 py-1.5 rounded-xl bg-white text-[16px] font-semibold text-right text-[var(--ink-primary)] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#008C8D]/40"
                        />
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleResetBudgets}
                  className="w-full min-h-[36px] rounded-xl bg-white text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  Kembalikan Target Default
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {data.softBudgets.map((item) => {
                const meta = getCategoryMeta(item.code);
                const targetVal = budgetPrefs.targets[item.code] ?? item.budget;
                const status = getBudgetStatus(item.spent, targetVal, budgetPrefs.warningPct);
                const pct =
                  targetVal > 0 ? Math.min(100, Math.round((item.spent / targetVal) * 100)) : 0;
                const realPct = targetVal > 0 ? Math.round((item.spent / targetVal) * 100) : 0;
                return (
                  <div
                    key={item.code}
                    className="rounded-2xl bg-[var(--bg-app)] p-2.5 space-y-1.5 min-w-0"
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="font-semibold text-[var(--ink-primary)] truncate">
                        {meta.shortLabel}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold tabular-nums shrink-0 ${status.badgeClass}`}
                      >
                        {realPct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: status.barColor }}
                      />
                    </div>
                    <p className="text-[10px] text-[var(--ink-muted)] tabular-nums truncate">
                      {formatCompact(item.spent)} / {formatCompact(targetVal)}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 5. Mode Lanjutan (collapsible) */}
          <section className="bg-[#E6ECEA] rounded-3xl overflow-hidden">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((prev) => !prev)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className="w-4 h-4 text-[#1F3330] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="text-xs font-bold text-[#1F3330] truncate">Mode Lanjutan</h2>
                  <p className="text-[10px] text-[#495D5A] truncate">
                    Audit selisih kas (Slh) & estimasi runway saldo
                  </p>
                </div>
              </div>
              {advancedOpen ? (
                <ChevronUp className="w-4 h-4 text-[#1F3330] shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#1F3330] shrink-0" aria-hidden="true" />
              )}
            </button>

            {advancedOpen && (
              <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-2.5 tabular-nums">
                <div className="rounded-2xl bg-white p-3 min-w-0">
                  <p className="text-[10px] font-semibold text-[#495D5A]">Audit Selisih (Slh)</p>
                  <p className="mt-1 text-sm font-bold text-[#1F3330] truncate">
                    {idr.format(data.advanced.slhNet)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#495D5A]">
                    {data.advanced.slhCount} item · cek {data.advanced.lastCheckDate}
                  </p>
                </div>

                <div className="rounded-2xl bg-white p-3 min-w-0">
                  <p className="text-[10px] font-semibold text-[#495D5A]">Estimasi Runway</p>
                  <p className="mt-1 text-sm font-bold text-[#005C47] truncate">
                    ~{data.advanced.runwayDays} hari
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#495D5A] truncate">
                    Saldo {formatCompact(data.advanced.totalLiquidBalance)} ·{' '}
                    {formatCompact(data.advanced.avgDailyExpense)}/hr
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
