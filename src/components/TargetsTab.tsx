import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Pencil,
  Plus,
  ShoppingCart,
  Target,
  Trash2,
  WalletCards,
  X,
} from 'lucide-react';
import type { AccountType, Transaction } from '../types/finance';
import { formatIDR, getTodayISO } from '../utils/ledger';
import type { MonthlyPlanState } from '../utils/monthlyPlan';
import type { ShoppingItem } from '../utils/shoppingList';
import {
  computeAvgPositiveNetFlow,
  generateSinkingFundId,
  type FundPriority,
  type SinkingFund,
} from '../utils/sinkingFunds';
import { PlottingSubTab } from './PlottingSubTab';
import { ShoppingSubTab } from './ShoppingSubTab';

const SOFT_CARD_CLASS =
  'bg-white rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.06)]';

function formatThousandsID(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

interface PillCurrencyInputProps {
  id: string;
  value: string;
  onChange: (digits: string) => void;
  placeholder?: string;
}

function PillCurrencyInput({
  id,
  value,
  onChange,
  placeholder = '0',
}: PillCurrencyInputProps) {
  const [focused, setFocused] = useState(false);
  const display = focused ? value : formatThousandsID(value);

  return (
    <div className="h-10 px-3.5 rounded-full bg-[#F7FAF9] border border-[#005C47]/15 flex items-center gap-1.5 transition-colors focus-within:bg-white focus-within:border-[#005C47]/45 focus-within:ring-2 focus-within:ring-[#005C47]/15">
      <span
        aria-hidden="true"
        className="text-xs font-semibold text-[#6B7E7B] select-none shrink-0"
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
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        className="w-full min-w-0 bg-transparent text-[16px] font-semibold text-[#142323] tabular-nums placeholder:text-[#9AA8A5] focus:outline-none"
      />
    </div>
  );
}

function formatPriorityBadge(priority: FundPriority): { label: string; className: string } {
  if (priority === 'tinggi') {
    return { label: 'Tinggi', className: 'bg-[#FCEFEB] text-[#A63B30]' };
  }
  if (priority === 'sedang') {
    return { label: 'Sedang', className: 'bg-[#FFF7ED] text-[#C2410C]' };
  }
  return { label: 'Rendah', className: 'bg-[#F4F7F6] text-[#4B5D5C]' };
}

function formatETA(
  remaining: number,
  avgPositiveNetFlow: number | null
): string {
  if (remaining <= 0) return 'Tercapai';
  if (!avgPositiveNetFlow || avgPositiveNetFlow <= 0) return '—';
  const months = Math.ceil(remaining / avgPositiveNetFlow);
  if (months <= 1) return '~1 bln';
  if (months >= 12) {
    const years = Math.floor(months / 12);
    const rem = months % 12;
    return rem > 0 ? `~${years} thn ${rem} bln` : `~${years} thn`;
  }
  return `~${months} bln`;
}

interface TargetsTabProps {
  funds: SinkingFund[];
  plan: MonthlyPlanState;
  shoppingList: ShoppingItem[];
  transactions: Transaction[];
  onChangeFunds: (next: SinkingFund[]) => void;
  onChangePlan: (next: MonthlyPlanState) => void;
  onChangeShoppingList: (next: ShoppingItem[]) => void;
  onAddTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  onAddTransactionsBulk: (txs: Omit<Transaction, 'id' | 'createdAt'>[]) => void;
  onAdjustTargetBalance: (targetId: string, delta: number) => void;
}

type PlanSubTab = 'plotting' | 'target' | 'belanja';

type SheetState =
  | { mode: 'create' }
  | { mode: 'edit'; fund: SinkingFund }
  | { mode: 'allocate'; fund: SinkingFund };

export default function TargetsTab({
  funds,
  plan,
  shoppingList,
  transactions,
  onChangeFunds,
  onChangePlan,
  onChangeShoppingList,
  onAddTransaction,
  onAddTransactionsBulk,
  onAdjustTargetBalance,
}: TargetsTabProps) {
  const [subTab, setSubTab] = useState<PlanSubTab>('plotting');
  const [sheet, setSheet] = useState<SheetState | null>(null);

  const avgPositiveNet = useMemo(
    () => computeAvgPositiveNetFlow(transactions),
    [transactions]
  );

  const summary = useMemo(() => {
    let totalTarget = 0;
    let totalCollected = 0;
    for (const f of funds) {
      totalTarget += f.targetNominal;
      totalCollected += Math.min(f.terkumpulNominal, f.targetNominal);
    }
    const totalCollectedRaw = funds.reduce((s, f) => s + f.terkumpulNominal, 0);
    const overallPct =
      totalTarget > 0 ? Math.min(100, Math.round((totalCollected / totalTarget) * 100)) : 0;
    return { totalTarget, totalCollected: totalCollectedRaw, overallPct };
  }, [funds]);

  const sortedFunds = useMemo(() => {
    const rank: Record<string, number> = { tinggi: 0, sedang: 1, rendah: 2 };
    return [...funds].sort((a, b) => {
      const ra = a.prioritas ? rank[a.prioritas] : 3;
      const rb = b.prioritas ? rank[b.prioritas] : 3;
      if (ra !== rb) return ra - rb;
      return b.updatedAt - a.updatedAt;
    });
  }, [funds]);

  return (
    <div className="space-y-4 pb-6">
      {/* Header + Segmented Control Pill: Plotting | Target | Belanja */}
      <header className="space-y-2.5 pt-0.5 px-0.5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-bold tracking-[-0.02em] text-[#142323] truncate">
            {subTab === 'plotting'
              ? 'Plotting'
              : subTab === 'target'
                ? 'Target'
                : 'Belanja'}
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Pilih tampilan Plotting, Target, atau Belanja"
          className="grid grid-cols-3 bg-white border border-[#005C47]/10 shadow-[0_1px_2px_rgba(12,34,32,0.05)] rounded-full p-0.5 w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'plotting'}
            onClick={() => setSubTab('plotting')}
            className={`inline-flex items-center justify-center gap-1 px-2 h-8 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
              subTab === 'plotting'
                ? 'bg-[#005C47] text-white'
                : 'text-[#4B5D5C] hover:text-[#142323]'
            }`}
          >
            <WalletCards className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Plotting</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'target'}
            onClick={() => setSubTab('target')}
            className={`inline-flex items-center justify-center gap-1 px-2 h-8 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
              subTab === 'target'
                ? 'bg-[#005C47] text-white'
                : 'text-[#4B5D5C] hover:text-[#142323]'
            }`}
          >
            <Target className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Target</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'belanja'}
            onClick={() => setSubTab('belanja')}
            className={`inline-flex items-center justify-center gap-1 px-2 h-8 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
              subTab === 'belanja'
                ? 'bg-[#005C47] text-white'
                : 'text-[#4B5D5C] hover:text-[#142323]'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Belanja</span>
          </button>
        </div>
      </header>

      {subTab === 'plotting' ? (
        <PlottingSubTab
          plan={plan}
          transactions={transactions}
          sinkingFunds={funds}
          onChangePlan={onChangePlan}
          onAddTransaction={onAddTransaction}
          onAdjustTargetBalance={onAdjustTargetBalance}
        />
      ) : subTab === 'belanja' ? (
        <ShoppingSubTab
          items={shoppingList}
          onChangeItems={onChangeShoppingList}
          onCheckoutTransactions={onAddTransactionsBulk}
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 px-0.5">
            <p className="text-[11px] text-[#4B5D5C] truncate">
              Sinking Funds &amp; Wishlist
            </p>
            <button
              type="button"
              onClick={() => setSheet({ mode: 'create' })}
              className="h-8 px-3.5 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Target</span>
            </button>
          </div>

      {/* Ringkasan Atas (Hero Mars Sparkling) */}
      <section
        aria-label="Ringkasan progres target"
        className="bg-[#005C47] text-white rounded-[24px] p-4 space-y-3 shadow-[0_1px_2px_rgba(0,92,71,0.12),0_10px_24px_-14px_rgba(0,92,71,0.45)]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-white/80">Total Terkumpul</p>
            <p className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums truncate">
              {formatIDR(summary.totalCollected)}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold text-[#E0F354] tabular-nums shrink-0">
            {summary.overallPct}%
          </span>
        </div>

        <div className="h-2 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#E0F354] transition-all"
            style={{ width: `${summary.overallPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/85 tabular-nums">
          <span>
            Target: <strong className="text-white">{formatIDR(summary.totalTarget)}</strong>
          </span>
          <span>
            Arus positif:{' '}
            <strong className="text-white">
              {avgPositiveNet !== null ? `${formatIDR(avgPositiveNet)}/bln` : '—'}
            </strong>
          </span>
        </div>
      </section>

      {/* Daftar Kartu Target */}
      {sortedFunds.length === 0 ? (
        <section className={`${SOFT_CARD_CLASS} p-6 text-center space-y-2.5`}>
          <div className="w-10 h-10 rounded-xl bg-[#ECFDF3] text-[#005C47] inline-flex items-center justify-center mx-auto">
            <Target className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-bold text-[#142323]">Belum ada target tabungan</h2>
          <p className="text-xs text-[#4B5D5C] leading-relaxed">
            Buat target untuk dana darurat, servis kendaraan, liburan, atau wishlist lainnya.
          </p>
          <button
            type="button"
            onClick={() => setSheet({ mode: 'create' })}
            className="mt-1 px-4 h-9 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Buat Target Pertama</span>
          </button>
        </section>
      ) : (
        <div className="space-y-3">
          {sortedFunds.map((fund) => {
            const pct =
              fund.targetNominal > 0
                ? Math.min(100, Math.round((fund.terkumpulNominal / fund.targetNominal) * 100))
                : 0;
            const remaining = Math.max(0, fund.targetNominal - fund.terkumpulNominal);
            const isDone = remaining === 0;
            const etaText = formatETA(remaining, avgPositiveNet);
            const badge = fund.prioritas ? formatPriorityBadge(fund.prioritas) : null;

            return (
              <section key={fund.id} className={`${SOFT_CARD_CLASS} p-4 space-y-3`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h2 className="text-sm font-bold text-[#142323] truncate">{fund.nama}</h2>
                      {badge && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      )}
                    </div>
                    {fund.catatan && (
                      <p className="text-[11px] text-[#4B5D5C] truncate">{fund.catatan}</p>
                    )}
                  </div>

                  <span
                    className={`text-xs font-bold tabular-nums shrink-0 inline-flex items-center gap-1 ${
                      isDone ? 'text-[#005C47]' : 'text-[#142323]'
                    }`}
                  >
                    {isDone && <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
                    {pct}%
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="h-2 rounded-full bg-[#ECF1F0] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: isDone ? '#16A34A' : '#005C47',
                    }}
                  />
                </div>

                {/* Angka & Estimasi */}
                <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                  <span className="text-[#4B5D5C] font-medium truncate">
                    <strong className="text-[#142323] font-bold">
                      {formatIDR(fund.terkumpulNominal)}
                    </strong>{' '}
                    / {formatIDR(fund.targetNominal)}
                  </span>
                  <span className="text-[#4B5D5C] shrink-0">
                    Est. <strong className="text-[#142323]">{etaText}</strong>
                  </span>
                </div>

                {/* Aksi Cepat */}
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setSheet({ mode: 'allocate', fund })}
                    className="flex-1 h-9 rounded-full bg-[#ECFDF3] hover:bg-[#D5F5E3] text-[#005C47] text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Alokasi Dana</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSheet({ mode: 'edit', fund })}
                    className="h-9 px-3.5 rounded-full bg-[#F4F7F6] hover:bg-[#E6ECEA] text-[#142323] text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-colors shrink-0"
                    aria-label={`Edit target ${fund.nama}`}
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Bottom Sheet */}
      {sheet && (
        <FundSheet
          key={sheet.mode === 'create' ? 'create' : `${sheet.mode}-${sheet.fund.id}`}
          sheet={sheet}
          onClose={() => setSheet(null)}
          onSaveFund={(nextFund, isEdit) => {
            if (isEdit) {
              onChangeFunds(funds.map((f) => (f.id === nextFund.id ? nextFund : f)));
            } else {
              onChangeFunds([nextFund, ...funds]);
            }
            setSheet(null);
          }}
          onDeleteFund={(id) => {
            onChangeFunds(funds.filter((f) => f.id !== id));
            setSheet(null);
          }}
          onAllocate={(id, nextCollected, recordTx) => {
            const target = funds.find((f) => f.id === id);
            onChangeFunds(
              funds.map((f) =>
                f.id === id
                  ? { ...f, terkumpulNominal: nextCollected, updatedAt: Date.now() }
                  : f
              )
            );
            if (recordTx && target) {
              onAddTransaction({
                date: getTodayISO(),
                type: 'expense',
                title: `Tabungan · ${target.nama}`,
                amount: recordTx.amount,
                account: recordTx.account,
                category: 'Tab',
                linkedTargetId: target.id,
                isLocked: false,
              });
            }
            setSheet(null);
          }}
        />
      )}
        </>
      )}
    </div>
  );
}

interface FundSheetProps {
  sheet: SheetState;
  onClose: () => void;
  onSaveFund: (fund: SinkingFund, isEdit: boolean) => void;
  onDeleteFund: (id: string) => void;
  onAllocate: (
    id: string,
    nextCollected: number,
    recordTx?: { amount: number; account: AccountType }
  ) => void;
}

function FundSheet({
  sheet,
  onClose,
  onSaveFund,
  onDeleteFund,
  onAllocate,
}: FundSheetProps) {
  const isAllocate = sheet.mode === 'allocate';
  const editingFund = sheet.mode === 'edit' ? sheet.fund : null;

  const [nama, setNama] = useState<string>(() => editingFund?.nama ?? '');
  const [targetDraft, setTargetDraft] = useState<string>(() =>
    editingFund ? String(editingFund.targetNominal) : ''
  );
  const [collectedDraft, setCollectedDraft] = useState<string>(() =>
    editingFund ? String(editingFund.terkumpulNominal) : ''
  );
  const [catatan, setCatatan] = useState<string>(() => editingFund?.catatan ?? '');
  const [prioritas, setPrioritas] = useState<FundPriority | ''>(
    () => editingFund?.prioritas ?? ''
  );

  // State khusus mode Alokasi
  const [allocDir, setAllocDir] = useState<'add' | 'sub'>('add');
  const [allocDraft, setAllocDraft] = useState<string>('');
  const [deductMainBalance, setDeductMainBalance] = useState<boolean>(false);
  const [allocAccount, setAllocAccount] = useState<AccountType>('mbank');
  const [errors, setErrors] = useState<{
    nama?: string;
    target?: string;
    alloc?: string;
  }>({});

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAllocate) {
      const amt = Number(allocDraft.replace(/\D/g, '')) || 0;
      if (amt <= 0) {
        setErrors({ alloc: 'Masukkan nominal alokasi lebih dari 0.' });
        return;
      }
      setErrors({});
      const base = sheet.fund.terkumpulNominal;
      const nextCollected =
        allocDir === 'add' ? base + amt : Math.max(0, base - amt);
      onAllocate(
        sheet.fund.id,
        nextCollected,
        allocDir === 'add' && deductMainBalance
          ? { amount: amt, account: allocAccount }
          : undefined
      );
      return;
    }

    const cleanNama = nama.trim();
    const targetVal = Number(targetDraft.replace(/\D/g, '')) || 0;
    const collectedVal = Number(collectedDraft.replace(/\D/g, '')) || 0;
    const nextErrors: { nama?: string; target?: string } = {};
    if (!cleanNama) {
      nextErrors.nama = 'Nama target wajib diisi.';
    }
    if (targetVal <= 0) {
      nextErrors.target = 'Target nominal harus lebih besar dari 0.';
    }
    if (nextErrors.nama || nextErrors.target) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});

    const payload: SinkingFund = {
      id: editingFund?.id ?? generateSinkingFundId(),
      nama: cleanNama,
      targetNominal: Math.round(targetVal),
      terkumpulNominal: Math.max(0, Math.round(collectedVal)),
      ...(catatan.trim() ? { catatan: catatan.trim() } : {}),
      ...(prioritas ? { prioritas } : {}),
      updatedAt: Date.now(),
    };
    onSaveFund(payload, Boolean(editingFund));
  };

  const allocAmount = Number(allocDraft.replace(/\D/g, '')) || 0;
  const previewCollected = isAllocate
    ? allocDir === 'add'
      ? sheet.fund.terkumpulNominal + allocAmount
      : Math.max(0, sheet.fund.terkumpulNominal - allocAmount)
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#142323]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fund-sheet-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] max-h-[90dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-4 pt-2.5 pb-2.5 border-b border-[rgba(17,24,39,0.06)]">
          <div
            aria-hidden="true"
            className="w-9 h-1 rounded-full bg-[#D1DBD8] mx-auto mb-2 sm:hidden"
          />
          <div className="flex items-center justify-between gap-2">
            <h2 id="fund-sheet-title" className="text-[15px] font-bold text-[#142323] truncate">
              {isAllocate
                ? `Alokasi · ${sheet.fund.nama}`
                : editingFund
                  ? 'Edit Target'
                  : 'Target Baru'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#4B5D5C] hover:bg-[#F4F7F6] shrink-0"
              aria-label="Tutup form target"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <form noValidate onSubmit={handleSubmitForm} className="px-4 pt-3 pb-2 space-y-3">
          {isAllocate ? (
            <>
              <div className="rounded-2xl bg-[#F4F7F6] px-3.5 py-2.5 flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#4B5D5C] font-medium">Terkumpul saat ini</span>
                <span className="font-bold text-[#142323]">
                  {formatIDR(sheet.fund.terkumpulNominal)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-0.5 bg-[#F4F7F6] p-0.5 rounded-full h-9">
                <button
                  type="button"
                  onClick={() => setAllocDir('add')}
                  className={`rounded-full text-[11px] font-semibold transition-all ${
                    allocDir === 'add'
                      ? 'bg-white text-[#005C47] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-[#4B5D5C]'
                  }`}
                >
                  + Tambah Dana
                </button>
                <button
                  type="button"
                  onClick={() => setAllocDir('sub')}
                  className={`rounded-full text-[11px] font-semibold transition-all ${
                    allocDir === 'sub'
                      ? 'bg-white text-[#A63B30] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-[#4B5D5C]'
                  }`}
                >
                  − Kurangi Dana
                </button>
              </div>

              <div>
                <label
                  htmlFor="fund-alloc-input"
                  className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1"
                >
                  Nominal Alokasi
                </label>
                <PillCurrencyInput
                  id="fund-alloc-input"
                  value={allocDraft}
                  onChange={(d) => {
                    setAllocDraft(d);
                    if (errors.alloc) setErrors((prev) => ({ ...prev, alloc: undefined }));
                  }}
                />
                {errors.alloc && (
                  <p className="mt-1 px-1 text-[11px] font-medium text-[#A63B30]">
                    {errors.alloc}
                  </p>
                )}
              </div>

              {/* Pintu 2: Toggle opsional potong saldo utama (catat di Harian) */}
              {allocDir === 'add' && (
                <div className="rounded-2xl bg-[#F4F7F6] border border-[rgba(17,24,39,0.06)] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold text-[#142323] leading-tight">
                        Potong saldo utama
                      </p>
                      <p className="text-[10px] text-[#4B5D5C] leading-tight">
                        Catat sebagai Tabungan di Harian
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={deductMainBalance}
                      aria-label="Potong saldo utama dan catat di Harian"
                      onClick={() => setDeductMainBalance((prev) => !prev)}
                      className={`relative w-11 h-6 rounded-full shrink-0 transition-colors ${
                        deductMainBalance ? 'bg-[#005C47]' : 'bg-[#D1DBD8]'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          deductMainBalance ? 'translate-x-5.5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {deductMainBalance && (
                    <div className="grid grid-cols-2 gap-0.5 bg-white p-0.5 rounded-full h-9 border border-[rgba(17,24,39,0.06)]">
                      <button
                        type="button"
                        onClick={() => setAllocAccount('wallet')}
                        className={`rounded-full text-[11px] font-semibold transition-colors ${
                          allocAccount === 'wallet' ? 'bg-[#005C47] text-white' : 'text-[#4B5D5C]'
                        }`}
                      >
                        Wallet
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllocAccount('mbank')}
                        className={`rounded-full text-[11px] font-semibold transition-colors ${
                          allocAccount === 'mbank' ? 'bg-[#005C47] text-white' : 'text-[#4B5D5C]'
                        }`}
                      >
                        MBank
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-2xl bg-[#ECFDF3] px-3.5 py-2.5 flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#005C47] font-medium">Saldo target setelahnya</span>
                <span className="font-bold text-[#005C47]">
                  {formatIDR(previewCollected)}
                </span>
              </div>

              <button
                type="submit"
                className="w-full h-11 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-sm font-semibold active:scale-[0.98] transition-colors"
              >
                Simpan Alokasi
              </button>
            </>
          ) : (
            <>
              <div>
                <label
                  htmlFor="fund-name"
                  className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1"
                >
                  Nama Target
                </label>
                <input
                  id="fund-name"
                  type="text"
                  value={nama}
                  onChange={(e) => {
                    setNama(e.target.value);
                    if (errors.nama) setErrors((prev) => ({ ...prev, nama: undefined }));
                  }}
                  placeholder="Contoh: Dana Darurat / Servis Motor"
                  className="w-full px-3.5 h-10 rounded-full border border-[#005C47]/15 bg-[#F7FAF9] text-[16px] text-[#142323] focus:bg-white focus:border-[#005C47]/45 focus:ring-2 focus:ring-[#005C47]/15 focus:outline-none"
                />
                {errors.nama && (
                  <p className="mt-1 px-1 text-[11px] font-medium text-[#A63B30]">
                    {errors.nama}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 items-start">
                <div>
                  <label
                    htmlFor="fund-target"
                    className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1"
                  >
                    Target Nominal
                  </label>
                  <PillCurrencyInput
                    id="fund-target"
                    value={targetDraft}
                    onChange={(d) => {
                      setTargetDraft(d);
                      if (errors.target) setErrors((prev) => ({ ...prev, target: undefined }));
                    }}
                  />
                  {errors.target && (
                    <p className="mt-1 px-1 text-[11px] font-medium text-[#A63B30]">
                      {errors.target}
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="fund-collected"
                    className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1"
                  >
                    Sudah Terkumpul
                  </label>
                  <PillCurrencyInput
                    id="fund-collected"
                    value={collectedDraft}
                    onChange={setCollectedDraft}
                  />
                </div>
              </div>

              <div>
                <span className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
                  Prioritas (opsional)
                </span>
                <div className="grid grid-cols-4 gap-1 bg-[#F4F7F6] p-0.5 rounded-full h-9">
                  {(
                    [
                      { value: '', label: 'None' },
                      { value: 'tinggi', label: 'Tinggi' },
                      { value: 'sedang', label: 'Sedang' },
                      { value: 'rendah', label: 'Rendah' },
                    ] as { value: FundPriority | ''; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setPrioritas(opt.value)}
                      className={`rounded-full text-[11px] font-semibold transition-all ${
                        prioritas === opt.value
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
                <label
                  htmlFor="fund-note"
                  className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1"
                >
                  Catatan (opsional)
                </label>
                <input
                  id="fund-note"
                  type="text"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Misal: deadline Juni 2027"
                  className="w-full px-3.5 h-10 rounded-full border border-[#005C47]/15 bg-[#F7FAF9] text-[16px] text-[#142323] focus:bg-white focus:border-[#005C47]/45 focus:ring-2 focus:ring-[#005C47]/15 focus:outline-none"
                />
              </div>

              <div className="pt-1 flex items-center gap-2">
                {editingFund && (
                  <button
                    type="button"
                    onClick={() => onDeleteFund(editingFund.id)}
                    className="h-11 px-4 rounded-full bg-[#FCEFEB] text-[#A63B30] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    aria-label="Hapus target"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Hapus</span>
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 h-11 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-sm font-semibold active:scale-[0.98] transition-colors"
                >
                  Simpan Target
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
