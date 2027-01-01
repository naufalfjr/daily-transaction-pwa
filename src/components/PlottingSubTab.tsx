import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  WalletCards,
  X,
} from 'lucide-react';
import {
  getCategoryColor,
  getCategoryMeta,
  USER_EXPENSE_CATEGORIES,
} from '../constants/categories';
import type {
  AccountType,
  ExpenseCategoryCode,
  Transaction,
} from '../types/finance';
import {
  formatIDR,
  formatMonthLabel,
  getCurrentMonthKey,
  getTodayISO,
  shiftMonthKey,
} from '../utils/ledger';
import {
  buildSavingsRecommendation,
  generatePlanItemId,
  resolveMonthlyIncome,
  type MonthlyPlanState,
  type PlanItem,
  type PlanItemKind,
  type SavingsRecommendation,
} from '../utils/monthlyPlan';
import type { SinkingFund } from '../utils/sinkingFunds';
import { CompactDatePicker } from './CompactDatePicker';

const SOFT_CARD_CLASS =
  'bg-white rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.06)]';

function formatThousandsID(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

interface PillMoneyInputProps {
  id: string;
  value: string;
  onChange: (digits: string) => void;
  onBlurCommit?: (digits: string) => void;
  placeholder?: string;
  className?: string;
  darkSurface?: boolean;
}

function PillMoneyInput({
  id,
  value,
  onChange,
  onBlurCommit,
  placeholder = '0',
  className = '',
  darkSurface = false,
}: PillMoneyInputProps) {
  const [focused, setFocused] = useState(false);
  const display = focused ? value : formatThousandsID(value);

  return (
    <div
      className={`h-10 px-3.5 rounded-full flex items-center gap-1.5 transition-colors ${
        darkSurface
          ? 'bg-white/15 border border-white/25 focus-within:bg-white/20 focus-within:border-[#E0F354]'
          : 'bg-[#F7FAF9] border border-[#005C47]/15 focus-within:bg-white focus-within:border-[#005C47]/45 focus-within:ring-2 focus-within:ring-[#005C47]/15'
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`text-xs font-semibold select-none shrink-0 ${
          darkSurface ? 'text-white/75' : 'text-[#6B7E7B]'
        }`}
      >
        Rp
      </span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={display}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          onBlurCommit?.(value);
        }}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        className={`w-full min-w-0 bg-transparent text-[16px] font-semibold tabular-nums focus:outline-none ${
          darkSurface
            ? 'text-white placeholder:text-white/50'
            : 'text-[#142323] placeholder:text-[#9AA8A5]'
        }`}
      />
    </div>
  );
}

interface PlottingSubTabProps {
  plan: MonthlyPlanState;
  transactions: Transaction[];
  sinkingFunds: SinkingFund[];
  onChangePlan: (next: MonthlyPlanState) => void;
  onAddTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  onAdjustTargetBalance: (targetId: string, delta: number) => void;
}

type PlanSheetMode =
  | { kind: 'add' }
  | { kind: 'edit'; item: PlanItem }
  | { kind: 'pay'; item: PlanItem }
  | { kind: 'recommend' };

export function PlottingSubTab({
  plan,
  transactions,
  sinkingFunds,
  onChangePlan,
  onAddTransaction,
  onAdjustTargetBalance,
}: PlottingSubTabProps) {
  const [planMonth, setPlanMonth] = useState<string>(() => getCurrentMonthKey());
  const [sheet, setSheet] = useState<PlanSheetMode | null>(null);

  const resolvedIncome = useMemo(
    () => resolveMonthlyIncome(plan.monthlyIncomeByMonth, planMonth),
    [plan.monthlyIncomeByMonth, planMonth]
  );

  const [incomeDraftOverride, setIncomeDraftOverride] = useState<{
    month: string;
    value: string;
  } | null>(null);

  const incomeDraft =
    incomeDraftOverride && incomeDraftOverride.month === planMonth
      ? incomeDraftOverride.value
      : resolvedIncome.value > 0
        ? String(resolvedIncome.value)
        : '';

  const monthPaidMap = useMemo(
    () => plan.paidStatusByMonth[planMonth] ?? {},
    [plan.paidStatusByMonth, planMonth]
  );

  const fixedAndSavingsItems = useMemo(
    () => plan.planItems.filter((it) => it.jenis === 'tetap' || it.jenis === 'tabungan'),
    [plan.planItems]
  );
  const variableItems = useMemo(
    () => plan.planItems.filter((it) => it.jenis === 'variabel'),
    [plan.planItems]
  );

  // Realisasi aktual per kategori dari transaksi Harian pada planMonth (kecualikan Slh & Tab)
  const actualByCategory = useMemo(() => {
    const map = new Map<ExpenseCategoryCode, number>();
    for (const tx of transactions) {
      if (tx.type !== 'expense') continue;
      if (tx.category === 'Slh' || tx.category === 'Tab') continue;
      if (!tx.date.startsWith(`${planMonth}-`)) continue;
      const code = (tx.category ?? 'Kns') as ExpenseCategoryCode;
      map.set(code, (map.get(code) ?? 0) + Math.abs(tx.amount));
    }
    return map;
  }, [transactions, planMonth]);

  const summary = useMemo(() => {
    const totalPlotting = plan.planItems.reduce((s, it) => s + it.nominal, 0);
    const totalPaidFixed = fixedAndSavingsItems.reduce(
      (s, it) => (monthPaidMap[it.id]?.paid ? s + it.nominal : s),
      0
    );
    const totalActualVariable = variableItems.reduce(
      (s, it) => s + (actualByCategory.get(it.kategori) ?? 0),
      0
    );
    const totalUsed = totalPaidFixed + totalActualVariable;
    const incomeVal = Number(incomeDraft.replace(/\D/g, '')) || 0;
    const freeBalance = incomeVal - totalPlotting;
    return { totalPlotting, totalUsed, incomeVal, freeBalance };
  }, [plan.planItems, fixedAndSavingsItems, variableItems, monthPaidMap, actualByCategory, incomeDraft]);

  const recommendation = useMemo<SavingsRecommendation | null>(
    () => buildSavingsRecommendation(transactions, summary.incomeVal, planMonth),
    [transactions, summary.incomeVal, planMonth]
  );

  const commitIncome = (rawDigits: string) => {
    const val = Number(rawDigits.replace(/\D/g, '')) || 0;
    onChangePlan({
      ...plan,
      monthlyIncomeByMonth: {
        ...plan.monthlyIncomeByMonth,
        [planMonth]: val,
      },
    });
    setIncomeDraftOverride(null);
  };

  const handleToggleManualPaid = (item: PlanItem) => {
    const current = Boolean(monthPaidMap[item.id]?.paid);
    onChangePlan({
      ...plan,
      paidStatusByMonth: {
        ...plan.paidStatusByMonth,
        [planMonth]: {
          ...monthPaidMap,
          [item.id]: { paid: !current },
        },
      },
    });
  };

  const handleApplyRecommendation = (rec: SavingsRecommendation) => {
    const nextItems = [...plan.planItems];
    for (const row of rec.items) {
      if (row.suggested <= 0) continue;
      const existingIdx = nextItems.findIndex(
        (it) => it.kategori === row.code && it.jenis === row.jenis
      );
      if (existingIdx >= 0) {
        nextItems[existingIdx] = {
          ...nextItems[existingIdx],
          nominal: row.suggested,
        };
      } else {
        nextItems.push({
          id: generatePlanItemId(),
          nama: row.label,
          nominal: row.suggested,
          kategori: row.code,
          jenis: row.jenis,
        });
      }
    }
    onChangePlan({
      ...plan,
      planItems: nextItems,
    });
    setSheet(null);
  };

  const renderFixedOrSavingRow = (item: PlanItem) => {
    const isPaid = Boolean(monthPaidMap[item.id]?.paid);
    const catMeta = getCategoryMeta(item.kategori);
    const catColor = getCategoryColor(item.kategori);
    const linkedTarget = item.linkedTargetId
      ? sinkingFunds.find((f) => f.id === item.linkedTargetId)
      : undefined;

    return (
      <div
        key={item.id}
        className={`px-3.5 py-3 space-y-2 transition-colors ${
          isPaid ? 'bg-[#F7FAF9]' : 'bg-white'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`text-[13px] font-semibold leading-tight truncate ${
                  isPaid ? 'text-[#4B5D5C] line-through' : 'text-[#142323]'
                }`}
              >
                {item.nama}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                  isPaid
                    ? 'bg-[#ECFDF3] text-[#005C47]'
                    : 'bg-[#F4F7F6] text-[#4B5D5C]'
                }`}
              >
                {isPaid ? 'Lunas' : 'Belum'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <span
                style={{ backgroundColor: catColor.softBg, color: catColor.softText }}
                className="px-2 py-0.5 rounded-full text-[10px] font-semibold leading-none"
              >
                {catMeta.shortLabel}
              </span>
              {linkedTarget && (
                <span className="px-2 py-0.5 rounded-full bg-[#ECFDF3] text-[#005C47] text-[10px] font-semibold leading-none truncate max-w-[140px]">
                  → {linkedTarget.nama}
                </span>
              )}
            </div>
          </div>

          <span className="text-[13px] font-bold text-[#142323] tabular-nums shrink-0">
            {formatIDR(item.nominal)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!isPaid && (
            <button
              type="button"
              onClick={() => setSheet({ kind: 'pay', item })}
              className="flex-1 h-8 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-[11px] font-semibold active:scale-[0.98] transition-colors"
            >
              Bayar &amp; Catat
            </button>
          )}
          <button
            type="button"
            onClick={() => handleToggleManualPaid(item)}
            className={`h-8 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 active:scale-[0.98] transition-colors shrink-0 ${
              isPaid
                ? 'flex-1 justify-center bg-[#ECFDF3] text-[#005C47]'
                : 'bg-[#F4F7F6] text-[#4B5D5C] hover:text-[#142323]'
            }`}
          >
            {isPaid ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tandai Belum</span>
              </>
            ) : (
              <>
                <Circle className="w-3 h-3" aria-hidden="true" />
                <span>Lunas</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSheet({ kind: 'edit', item })}
            className="w-8 h-8 rounded-full bg-[#F4F7F6] hover:bg-[#E6ECEA] text-[#4B5D5C] inline-flex items-center justify-center shrink-0"
            aria-label={`Edit pos ${item.nama}`}
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  };

  const renderVariableRow = (item: PlanItem) => {
    const catMeta = getCategoryMeta(item.kategori);
    const catColor = getCategoryColor(item.kategori);
    const spent = actualByCategory.get(item.kategori) ?? 0;
    const rawPct = item.nominal > 0 ? (spent / item.nominal) * 100 : 0;
    const barPct = Math.min(100, Math.round(rawPct));
    const remaining = item.nominal - spent;
    const isOver = remaining < 0;
    const isNear = !isOver && rawPct >= 85;
    const barColor = isOver ? '#A63B30' : isNear ? '#D97400' : '#005C47';

    return (
      <div key={item.id} className="px-3.5 py-3 space-y-2 bg-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[13px] font-semibold text-[#142323] leading-tight truncate">
              {item.nama}
            </span>
            <span
              style={{ backgroundColor: catColor.softBg, color: catColor.softText }}
              className="px-2 py-0.5 rounded-full text-[10px] font-semibold leading-none shrink-0"
            >
              {catMeta.shortLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSheet({ kind: 'edit', item })}
            className="w-7 h-7 rounded-full bg-[#F4F7F6] hover:bg-[#E6ECEA] text-[#4B5D5C] inline-flex items-center justify-center shrink-0"
            aria-label={`Edit pos ${item.nama}`}
          >
            <Pencil className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>

        <div className="h-2 rounded-full bg-[#ECF1F0] overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${barPct}%`, backgroundColor: barColor }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
          <span className="text-[#4B5D5C] truncate">
            Terpakai <strong className="text-[#142323] font-bold">{formatIDR(spent)}</strong> /{' '}
            {formatIDR(item.nominal)}
          </span>
          <span
            className={`font-semibold shrink-0 ${
              isOver ? 'text-[#A63B30]' : isNear ? 'text-[#9A4D06]' : 'text-[#005C47]'
            }`}
          >
            {isOver
              ? `Lebih ${formatIDR(Math.abs(remaining))}`
              : `Sisa ${formatIDR(remaining)}`}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Bulan Ringkas */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="inline-flex items-center bg-white border border-[#005C47]/10 shadow-[0_1px_2px_rgba(12,34,32,0.05)] rounded-full p-0.5">
          <button
            type="button"
            onClick={() => setPlanMonth((m) => shiftMonthKey(m, -1))}
            className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#005C47] hover:bg-[#ECFDF3] active:scale-95 transition-transform"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="px-2 text-[11px] font-semibold text-[#142323] min-w-[96px] text-center whitespace-nowrap tabular-nums">
            {formatMonthLabel(planMonth)}
          </span>
          <button
            type="button"
            onClick={() => setPlanMonth((m) => shiftMonthKey(m, 1))}
            className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#005C47] hover:bg-[#ECFDF3] active:scale-95 transition-transform"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSheet({ kind: 'add' })}
          className="h-8 px-3.5 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Pos</span>
        </button>
      </div>

      {/* Kartu Ringkasan Atas */}
      <section
        aria-label="Ringkasan plotting bulanan"
        className="bg-[#005C47] text-white rounded-[24px] p-4 space-y-3 shadow-[0_1px_2px_rgba(0,92,71,0.12),0_10px_24px_-14px_rgba(0,92,71,0.45)]"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            commitIncome(incomeDraft);
          }}
          className="space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="monthly-plan-income"
              className="text-[11px] font-medium text-white/80"
            >
              Dana / Gaji Bulan Ini
            </label>
            {resolvedIncome.isFallback && resolvedIncome.fallbackMonth && (
              <span className="text-[10px] font-medium text-[#E0F354]">
                Mengikuti {formatMonthLabel(resolvedIncome.fallbackMonth)}
              </span>
            )}
          </div>
          <PillMoneyInput
            id="monthly-plan-income"
            value={incomeDraft}
            onChange={(d) => {
              setIncomeDraftOverride({ month: planMonth, value: d });
            }}
            onBlurCommit={commitIncome}
            placeholder="0"
            darkSurface
          />
        </form>

        <div className="grid grid-cols-3 gap-2 pt-1 tabular-nums">
          <div className="rounded-2xl bg-white/10 px-2.5 py-2 min-w-0">
            <p className="text-[10px] text-white/75 truncate">Total Plot</p>
            <p className="mt-0.5 text-xs font-bold text-white truncate">
              {formatIDR(summary.totalPlotting)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 px-2.5 py-2 min-w-0">
            <p className="text-[10px] text-white/75 truncate">Terpakai</p>
            <p className="mt-0.5 text-xs font-bold text-[#E0F354] truncate">
              {formatIDR(summary.totalUsed)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 px-2.5 py-2 min-w-0">
            <p className="text-[10px] text-white/75 truncate">Sisa Bebas</p>
            <p
              className={`mt-0.5 text-xs font-bold truncate ${
                summary.freeBalance >= 0 ? 'text-[#E0F354]' : 'text-[#FFD7CF]'
              }`}
            >
              {summary.freeBalance < 0
                ? `-${formatIDR(Math.abs(summary.freeBalance))}`
                : formatIDR(summary.freeBalance)}
            </p>
          </div>
        </div>
      </section>

      {/* Banner Analisis & Saran Hemat */}
      <button
        type="button"
        onClick={() => setSheet({ kind: 'recommend' })}
        className="w-full rounded-[20px] bg-[#ECFDF3] border border-[#005C47]/15 px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#DDF5E7] active:scale-[0.99] transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-lg bg-[#005C47] text-[#E0F354] inline-flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <p className="text-[13px] font-bold text-[#005C47] leading-tight truncate">
              Analisis &amp; Saran Hemat
            </p>
            <p className="text-[11px] text-[#2F5249] leading-tight truncate tabular-nums">
              {recommendation
                ? `Potensi hemat ±${formatIDR(recommendation.potentialSavings)} dari ${recommendation.monthsAnalyzed} bln terakhir`
                : 'Hitung saran plotting dari riwayat transaksi'}
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-[#005C47] shrink-0" aria-hidden="true" />
      </button>

      {/* Daftar Checklist Pos Plotting */}
      {plan.planItems.length === 0 ? (
        <section className={`${SOFT_CARD_CLASS} p-6 text-center space-y-2.5`}>
          <div className="w-10 h-10 rounded-xl bg-[#ECFDF3] text-[#005C47] inline-flex items-center justify-center mx-auto">
            <WalletCards className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-bold text-[#142323]">Belum ada pos plotting</h2>
          <p className="text-xs text-[#4B5D5C] leading-relaxed">
            Catat tagihan tetap, alokasi tabungan, atau rencana belanja variabel untuk awal bulan.
          </p>
          <button
            type="button"
            onClick={() => setSheet({ kind: 'add' })}
            className="mt-1 px-4 h-9 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tambah Pos Pertama</span>
          </button>
        </section>
      ) : (
        <div className="space-y-4">
          {fixedAndSavingsItems.length > 0 && (
            <section className="space-y-1.5">
              <h2 className="px-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
                Tagihan Tetap &amp; Tabungan
              </h2>
              <div className={`${SOFT_CARD_CLASS} overflow-hidden divide-y divide-[rgba(17,24,39,0.06)]`}>
                {fixedAndSavingsItems.map(renderFixedOrSavingRow)}
              </div>
            </section>
          )}

          {variableItems.length > 0 && (
            <section className="space-y-1.5">
              <h2 className="px-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
                Alokasi Variabel
              </h2>
              <div className={`${SOFT_CARD_CLASS} overflow-hidden divide-y divide-[rgba(17,24,39,0.06)]`}>
                {variableItems.map(renderVariableRow)}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Bottom Sheet: Tambah/Edit Pos */}
      {(sheet?.kind === 'add' || sheet?.kind === 'edit') && (
        <PlanItemSheet
          key={sheet.kind === 'add' ? 'add' : `edit-${sheet.item.id}`}
          editingItem={sheet.kind === 'edit' ? sheet.item : null}
          existingItems={plan.planItems}
          sinkingFunds={sinkingFunds}
          onClose={() => setSheet(null)}
          onSave={(nextItem, isEdit) => {
            onChangePlan({
              ...plan,
              planItems: isEdit
                ? plan.planItems.map((it) => (it.id === nextItem.id ? nextItem : it))
                : [...plan.planItems, nextItem],
            });
            setSheet(null);
          }}
          onDelete={(id) => {
            onChangePlan({
              ...plan,
              planItems: plan.planItems.filter((it) => it.id !== id),
            });
            setSheet(null);
          }}
        />
      )}

      {/* Bottom Sheet: Bayar & Catat */}
      {sheet?.kind === 'pay' && (
        <PayPlanItemSheet
          key={`pay-${sheet.item.id}`}
          item={sheet.item}
          onClose={() => setSheet(null)}
          onConfirm={({ amount, account, date }) => {
            const isSaving = sheet.item.jenis === 'tabungan' || Boolean(sheet.item.linkedTargetId);
            const categoryCode: ExpenseCategoryCode = isSaving ? 'Tab' : sheet.item.kategori;

            onAddTransaction({
              date,
              type: 'expense',
              title: sheet.item.nama,
              amount,
              account,
              category: categoryCode,
              ...(sheet.item.linkedTargetId ? { linkedTargetId: sheet.item.linkedTargetId } : {}),
              isLocked: false,
            });

            if (sheet.item.linkedTargetId) {
              onAdjustTargetBalance(sheet.item.linkedTargetId, amount);
            }

            onChangePlan({
              ...plan,
              paidStatusByMonth: {
                ...plan.paidStatusByMonth,
                [planMonth]: {
                  ...monthPaidMap,
                  [sheet.item.id]: { paid: true },
                },
              },
            });
            setSheet(null);
          }}
        />
      )}

      {/* Bottom Sheet: Analisis & Saran Hemat */}
      {sheet?.kind === 'recommend' && (
        <RecommendationSheet
          recommendation={recommendation}
          incomeVal={summary.incomeVal}
          onClose={() => setSheet(null)}
          onApply={handleApplyRecommendation}
        />
      )}
    </div>
  );
}

interface PlanItemSheetProps {
  editingItem: PlanItem | null;
  existingItems: PlanItem[];
  sinkingFunds: SinkingFund[];
  onClose: () => void;
  onSave: (item: PlanItem, isEdit: boolean) => void;
  onDelete: (id: string) => void;
}

function PlanItemSheet({
  editingItem,
  existingItems,
  sinkingFunds,
  onClose,
  onSave,
  onDelete,
}: PlanItemSheetProps) {
  const [nama, setNama] = useState<string>(() => editingItem?.nama ?? '');
  const [nominalDraft, setNominalDraft] = useState<string>(() =>
    editingItem ? String(editingItem.nominal) : ''
  );
  const [jenis, setJenis] = useState<PlanItemKind>(() => editingItem?.jenis ?? 'tetap');
  const [kategori, setKategori] = useState<ExpenseCategoryCode>(() =>
    editingItem ? editingItem.kategori : 'Tgh'
  );
  const [linkedTargetId, setLinkedTargetId] = useState<string>(
    () => editingItem?.linkedTargetId ?? ''
  );
  const [errors, setErrors] = useState<{
    nama?: string;
    nominal?: string;
    kategori?: string;
  }>({});

  // Kategori yang sudah dipakai pos variabel lain (anti-duplikasi khusus jenis variabel)
  const usedVariableCategories = useMemo(() => {
    const set = new Set<ExpenseCategoryCode>();
    for (const it of existingItems) {
      if (it.jenis === 'variabel' && it.id !== editingItem?.id) {
        set.add(it.kategori);
      }
    }
    return set;
  }, [existingItems, editingItem?.id]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleChangeJenis = (next: PlanItemKind) => {
    setJenis(next);
    setErrors((p) => ({ ...p, kategori: undefined }));
    if (next === 'tabungan') {
      setKategori('Tab');
    } else if (next === 'tetap' && kategori === 'Tab') {
      setKategori('Tgh');
    } else if (next === 'variabel') {
      const candidate = kategori === 'Tab' ? 'Kns' : kategori;
      if (usedVariableCategories.has(candidate)) {
        const firstFree = USER_EXPENSE_CATEGORIES.find(
          (c) => !usedVariableCategories.has(c.code)
        );
        if (firstFree) setKategori(firstFree.code);
      } else {
        setKategori(candidate);
      }
    }
    if (next !== 'tabungan') {
      setLinkedTargetId('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNama = nama.trim();
    const nominalVal = Number(nominalDraft.replace(/\D/g, '')) || 0;
    const nextErr: { nama?: string; nominal?: string; kategori?: string } = {};
    if (!cleanNama) nextErr.nama = 'Nama pos wajib diisi.';
    if (nominalVal <= 0) nextErr.nominal = 'Nominal harus lebih besar dari 0.';
    if (jenis === 'variabel' && usedVariableCategories.has(kategori)) {
      nextErr.kategori = 'Kategori ini sudah dipakai pos variabel lain.';
    }
    if (nextErr.nama || nextErr.nominal || nextErr.kategori) {
      setErrors(nextErr);
      return;
    }

    const payload: PlanItem = {
      id: editingItem?.id ?? generatePlanItemId(),
      nama: cleanNama,
      nominal: Math.round(nominalVal),
      kategori: jenis === 'tabungan' ? 'Tab' : kategori,
      jenis,
      ...(jenis === 'tabungan' && linkedTargetId ? { linkedTargetId } : {}),
    };
    onSave(payload, Boolean(editingItem));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#142323]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-sheet-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] max-h-[90dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-4 pt-2.5 pb-2.5 border-b border-[rgba(17,24,39,0.06)]">
          <div aria-hidden="true" className="w-9 h-1 rounded-full bg-[#D1DBD8] mx-auto mb-2 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <h2 id="plan-sheet-title" className="text-[15px] font-bold text-[#142323]">
              {editingItem ? 'Edit Pos Plotting' : 'Pos Plotting Baru'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#4B5D5C] hover:bg-[#F4F7F6]"
              aria-label="Tutup form pos"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <form noValidate onSubmit={handleSubmit} className="px-4 pt-3 pb-2 space-y-3">
          {/* Jenis */}
          <div>
            <span className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
              Jenis Pos
            </span>
            <div className="grid grid-cols-3 gap-1 bg-[#F4F7F6] p-0.5 rounded-full h-9">
              {(
                [
                  { value: 'tetap', label: 'Tetap' },
                  { value: 'variabel', label: 'Variabel' },
                  { value: 'tabungan', label: 'Tabungan' },
                ] as { value: PlanItemKind; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleChangeJenis(opt.value)}
                  className={`rounded-full text-[11px] font-semibold transition-all ${
                    jenis === opt.value
                      ? 'bg-white text-[#005C47] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-[#4B5D5C]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="plan-name" className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
              Nama Pos
            </label>
            <input
              id="plan-name"
              type="text"
              value={nama}
              onChange={(e) => {
                setNama(e.target.value);
                if (errors.nama) setErrors((p) => ({ ...p, nama: undefined }));
              }}
              placeholder="Contoh: Listrik / WiFi / Dana Darurat"
              className="w-full px-3.5 h-10 rounded-full border border-[#005C47]/15 bg-[#F7FAF9] text-[16px] text-[#142323] focus:bg-white focus:border-[#005C47]/45 focus:ring-2 focus:ring-[#005C47]/15 focus:outline-none"
            />
            {errors.nama && (
              <p className="mt-1 px-1 text-[11px] font-medium text-[#A63B30]">{errors.nama}</p>
            )}
          </div>

          <div>
            <label htmlFor="plan-nominal" className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
              Nominal
            </label>
            <PillMoneyInput
              id="plan-nominal"
              value={nominalDraft}
              onChange={(d) => {
                setNominalDraft(d);
                if (errors.nominal) setErrors((p) => ({ ...p, nominal: undefined }));
              }}
            />
            {errors.nominal && (
              <p className="mt-1 px-1 text-[11px] font-medium text-[#A63B30]">{errors.nominal}</p>
            )}
          </div>

          {jenis === 'tabungan' ? (
            sinkingFunds.length > 0 && (
              <div>
                <label
                  htmlFor="plan-linked-target"
                  className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1"
                >
                  Hubungkan ke Target (Opsional)
                </label>
                <select
                  id="plan-linked-target"
                  value={linkedTargetId}
                  onChange={(e) => setLinkedTargetId(e.target.value)}
                  className="w-full h-10 pl-3.5 pr-9 rounded-full border border-[#005C47]/15 bg-[#F7FAF9] text-[16px] sm:text-sm font-medium text-[#142323] focus:bg-white focus:border-[#005C47]/45 focus:outline-none"
                >
                  <option value="">Tidak ada</option>
                  {sinkingFunds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nama}
                    </option>
                  ))}
                </select>
              </div>
            )
          ) : (
            <div>
              <span className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
                Kategori
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {USER_EXPENSE_CATEGORIES.map((cat) => {
                  const isUsed = jenis === 'variabel' && usedVariableCategories.has(cat.code);
                  const active = kategori === cat.code && !isUsed;
                  const token = getCategoryColor(cat.code);
                  return (
                    <button
                      key={cat.code}
                      type="button"
                      disabled={isUsed}
                      onClick={() => {
                        setKategori(cat.code);
                        if (errors.kategori) setErrors((p) => ({ ...p, kategori: undefined }));
                      }}
                      style={
                        isUsed
                          ? undefined
                          : active
                            ? { backgroundColor: token.solidBg, color: token.solidText }
                            : { backgroundColor: token.softBg, color: token.softText }
                      }
                      className={`px-3 h-9 rounded-full text-[11px] font-semibold text-left truncate transition-transform ${
                        isUsed
                          ? 'bg-[#F4F7F6] text-[#8DA09C] opacity-70 cursor-not-allowed'
                          : 'active:scale-95'
                      }`}
                    >
                      {isUsed ? `${cat.shortLabel} · Sudah dipakai` : cat.shortLabel}
                    </button>
                  );
                })}
              </div>
              {errors.kategori && (
                <p className="mt-1 px-1 text-[11px] font-medium text-[#A63B30]">
                  {errors.kategori}
                </p>
              )}
            </div>
          )}

          <div className="pt-1 flex items-center gap-2">
            {editingItem && (
              <button
                type="button"
                onClick={() => onDelete(editingItem.id)}
                className="h-11 px-4 rounded-full bg-[#FCEFEB] text-[#A63B30] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Hapus</span>
              </button>
            )}
            <button
              type="submit"
              className="flex-1 h-11 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-sm font-semibold active:scale-[0.98] transition-colors"
            >
              Simpan Pos
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface PayPlanItemSheetProps {
  item: PlanItem;
  onClose: () => void;
  onConfirm: (data: { amount: number; account: AccountType; date: string }) => void;
}

function PayPlanItemSheet({ item, onClose, onConfirm }: PayPlanItemSheetProps) {
  const [amountDraft, setAmountDraft] = useState<string>(String(item.nominal));
  const [account, setAccount] = useState<AccountType>('mbank');
  const [date, setDate] = useState<string>(() => getTodayISO());
  const [error, setError] = useState<string>('');

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amountDraft.replace(/\D/g, '')) || 0;
    if (amt <= 0) {
      setError('Nominal pembayaran harus lebih dari 0.');
      return;
    }
    onConfirm({ amount: Math.round(amt), account, date });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#142323]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-sheet-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative w-full max-w-md bg-white rounded-t-[28px] sm:rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] px-4 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
        <div aria-hidden="true" className="w-9 h-1 rounded-full bg-[#D1DBD8] mx-auto mb-2 sm:hidden" />
        <div className="flex items-center justify-between pb-2.5 border-b border-[rgba(17,24,39,0.06)]">
          <h2 id="pay-sheet-title" className="text-[15px] font-bold text-[#142323] truncate">
            Bayar &amp; Catat · {item.nama}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#4B5D5C] hover:bg-[#F4F7F6]"
            aria-label="Tutup konfirmasi bayar"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="mt-3 space-y-3">
          <div>
            <label htmlFor="pay-amount" className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
              Nominal Pembayaran
            </label>
            <PillMoneyInput
              id="pay-amount"
              value={amountDraft}
              onChange={(d) => {
                setAmountDraft(d);
                if (error) setError('');
              }}
            />
            {error && <p className="mt-1 px-1 text-[11px] font-medium text-[#A63B30]">{error}</p>}
          </div>

          <div className="grid grid-cols-2 gap-2 items-end">
            <div>
              <label htmlFor="pay-date" className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
                Tanggal
              </label>
              <CompactDatePicker id="pay-date" value={date} onChange={setDate} />
            </div>
            <div>
              <span className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">Akun</span>
              <div className="grid grid-cols-2 gap-0.5 bg-[#F4F7F6] p-0.5 rounded-full h-10">
                <button
                  type="button"
                  onClick={() => setAccount('wallet')}
                  className={`rounded-full text-[11px] font-semibold transition-all ${
                    account === 'wallet'
                      ? 'bg-white text-[#142323] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-[#4B5D5C]'
                  }`}
                >
                  Wallet
                </button>
                <button
                  type="button"
                  onClick={() => setAccount('mbank')}
                  className={`rounded-full text-[11px] font-semibold transition-all ${
                    account === 'mbank'
                      ? 'bg-white text-[#005C47] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-[#4B5D5C]'
                  }`}
                >
                  MBank
                </button>
              </div>
            </div>
          </div>

          <div className="pt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-full bg-[#F4F7F6] text-xs font-semibold text-[#4B5D5C]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="flex-1 h-11 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-sm font-semibold active:scale-[0.98] transition-colors"
            >
              Catat &amp; Tandai Lunas
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface RecommendationSheetProps {
  recommendation: SavingsRecommendation | null;
  incomeVal: number;
  onClose: () => void;
  onApply: (rec: SavingsRecommendation) => void;
}

function RecommendationSheet({
  recommendation,
  incomeVal,
  onClose,
  onApply,
}: RecommendationSheetProps) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#142323]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rec-sheet-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] max-h-[90dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-4 pt-2.5 pb-2.5 border-b border-[rgba(17,24,39,0.06)]">
          <div aria-hidden="true" className="w-9 h-1 rounded-full bg-[#D1DBD8] mx-auto mb-2 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <h2 id="rec-sheet-title" className="text-[15px] font-bold text-[#142323]">
              Analisis &amp; Saran Hemat
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#4B5D5C] hover:bg-[#F4F7F6]"
              aria-label="Tutup analisis"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="px-4 pt-3 pb-2 space-y-3">
          {!recommendation ? (
            <div className="rounded-2xl bg-[#F4F7F6] p-5 text-center space-y-1.5">
              <p className="text-[13px] font-bold text-[#142323]">
                Belum cukup riwayat pengeluaran
              </p>
              <p className="text-xs text-[#4B5D5C] leading-relaxed">
                Catat transaksi pengeluaran di tab Harian minimal 1 bulan agar rekomendasi hemat dapat dihitung otomatis (mengecualikan Slh &amp; Tabungan).
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-[#ECFDF3] p-3.5 space-y-1 tabular-nums">
                <p className="text-xs font-bold text-[#005C47]">
                  Hemat ±{formatIDR(recommendation.potentialSavings)} dibanding rata-rata{' '}
                  {recommendation.monthsAnalyzed} bulan terakhir
                </p>
                <p className="text-[11px] text-[#2F5249]">
                  Rata-rata {formatIDR(recommendation.totalHistoricalAvg)} → Saran{' '}
                  <strong>{formatIDR(recommendation.totalSuggested)}</strong>
                  {recommendation.incomeAdaptiveApplied && incomeVal > 0
                    ? ` · Adaptif gaji ${formatIDR(incomeVal)}`
                    : ''}
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-[rgba(17,24,39,0.06)] divide-y divide-[rgba(17,24,39,0.06)] overflow-hidden">
                {recommendation.items.map((row) => (
                  <div
                    key={row.code}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[#142323] truncate">
                          {row.label}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full bg-[#F4F7F6] text-[9px] font-semibold text-[#4B5D5C]">
                          {row.jenis === 'tetap' ? 'Tetap' : 'Variabel'}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#4B5D5C] mt-0.5">
                        Rata-rata {formatIDR(row.avgMonthly)} →{' '}
                        <strong className="text-[#142323]">
                          Saran {formatIDR(row.suggested)}
                        </strong>
                      </p>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        row.cutPct > 0
                          ? 'bg-[#ECFDF3] text-[#005C47]'
                          : 'bg-[#F4F7F6] text-[#4B5D5C]'
                      }`}
                    >
                      {row.cutPct > 0 ? `-${row.cutPct}%` : 'Tetap'}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onApply(recommendation)}
                className="w-full h-11 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-sm font-semibold active:scale-[0.98] transition-colors"
              >
                Terapkan ke Plotting
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
