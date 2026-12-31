import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Lock, Trash2, Unlock, X } from 'lucide-react';
import {
  getCategoryColor,
  getCategoryMeta,
  USER_EXPENSE_CATEGORIES,
} from '../constants/categories';
import type {
  AccountType,
  ExpenseCategoryCode,
  IncomeTag,
  Transaction,
  TransactionType,
} from '../types/finance';
import { formatCompactIDR, formatIDR, getTodayISO } from '../utils/ledger';
import type { TransactionPreset } from '../utils/presets';
import type { SinkingFund } from '../utils/sinkingFunds';
import { CategoryIcon } from './CategoryIcon';
import { CompactDatePicker } from './CompactDatePicker';

interface TransactionSheetProps {
  editingTx: Transaction | null;
  presetTx?: Transaction | null;
  presets?: TransactionPreset[];
  sinkingFunds?: SinkingFund[];
  onOpenManagePresets?: () => void;
  isAutoLocked?: boolean;
  defaultDate?: string;
  onUnlockAutoDay?: (date: string) => void;
  onClose: () => void;
  onSave: (tx: Omit<Transaction, 'id' | 'createdAt'>, existingId?: string) => void;
  onSaveBulk?: (items: Omit<Transaction, 'id' | 'createdAt'>[]) => void;
  onDelete: (id: string) => void;
}

type InputMode = 'single' | 'bulk';
type BulkDirection = 'expense' | 'income';

interface ParsedBulkItem {
  txType: BulkDirection | 'adjustment';
  title: string;
  amount: number;
  category?: ExpenseCategoryCode;
  incomeTag?: IncomeTag;
  account: AccountType;
}

const CATEGORY_ALIAS: Record<string, ExpenseCategoryCode> = {
  kns: 'Kns',
  konsumsi: 'Kns',
  makan: 'Kns',
  minum: 'Kns',
  jajan: 'Kns',
  kopi: 'Kns',
  trs: 'Trs',
  transport: 'Trs',
  transportasi: 'Trs',
  bensin: 'Trs',
  ojol: 'Trs',
  parkir: 'Trs',
  tol: 'Trs',
  prb: 'Prb',
  pribadi: 'Prb',
  belanja: 'Prb',
  hobi: 'Prb',
  rmh: 'Rmh',
  rumah: 'Rmh',
  dapur: 'Rmh',
  kebersihan: 'Rmh',
  tgh: 'Tgh',
  tagihan: 'Tgh',
  utilitas: 'Tgh',
  listrik: 'Tgh',
  internet: 'Tgh',
  wifi: 'Tgh',
  air: 'Tgh',
  pulsa: 'Tgh',
  sewa: 'Tgh',
  top: 'Top',
  topup: 'Top',
  'top-up': 'Top',
  ewallet: 'Top',
  'e-wallet': 'Top',
  gopay: 'Top',
  ovo: 'Top',
  dana: 'Top',
  shopeepay: 'Top',
  kes: 'Kes',
  kesehatan: 'Kes',
  obat: 'Kes',
  dokter: 'Kes',
  vitamin: 'Kes',
  apotek: 'Kes',
  slh: 'Slh',
  selisih: 'Slh',
  koreksi: 'Slh',
};

const ACCOUNT_ALIAS: Record<string, AccountType> = {
  wallet: 'wallet',
  wlt: 'wallet',
  cash: 'wallet',
  tunai: 'wallet',
  dompet: 'wallet',
  mbank: 'mbank',
  mbk: 'mbank',
  bank: 'mbank',
  rek: 'mbank',
  rekening: 'mbank',
  transfer: 'mbank',
};

const INCOME_KEYWORDS = new Set([
  'masuk',
  'pemasukan',
  'income',
  'inc',
  'in',
  'gaji',
  'bonus',
  'terima',
]);

const EXPENSE_KEYWORDS = new Set([
  'keluar',
  'pengeluaran',
  'expense',
  'exp',
  'out',
  'beli',
  'bayar',
]);

interface QuickChip {
  label: string;
  insert: string;
  kind: 'cat' | 'dir' | 'acc';
  catCode?: ExpenseCategoryCode;
}

const BULK_QUICK_CHIPS: QuickChip[] = [
  ...USER_EXPENSE_CATEGORIES.map((c) => ({
    label: c.shortLabel,
    insert: c.shortLabel.toLowerCase(),
    kind: 'cat' as const,
    catCode: c.code,
  })),
  { label: 'Selisih', insert: 'selisih', kind: 'cat', catCode: 'Slh' },
  { label: '+ Masuk', insert: 'masuk', kind: 'dir' },
  { label: 'Gaji', insert: 'gaji', kind: 'dir' },
  { label: 'Wallet', insert: 'wallet', kind: 'acc' },
  { label: 'MBank', insert: 'mbank', kind: 'acc' },
];

function parseBulkAmount(token: string): { amount: number; hasPlus: boolean; hasMinus: boolean } | null {
  const trimmed = token.toLowerCase().trim();
  const hasPlus = trimmed.startsWith('+');
  const hasMinus = trimmed.startsWith('-');
  const body = hasPlus || hasMinus ? trimmed.slice(1) : trimmed;

  const match = body.match(/^(\d+(?:[.,]\d+)?)(rb|k|jt)?$/);
  if (!match) return null;

  const numPart = match[1];
  const suffix = match[2];

  let val: number;
  if (suffix === 'jt') {
    val = Math.round(Number(numPart.replace(',', '.')) * 1_000_000);
  } else if (suffix === 'rb' || suffix === 'k') {
    val = Math.round(Number(numPart.replace(',', '.')) * 1_000);
  } else {
    val = Number(numPart.replace(/[.,]/g, ''));
  }

  if (!Number.isFinite(val) || val <= 0) return null;
  return { amount: val, hasPlus, hasMinus };
}

function parseBulkLines(
  text: string,
  defaultDirection: BulkDirection,
  defaultCategory: ExpenseCategoryCode,
  defaultAccount: AccountType
): {
  valid: ParsedBulkItem[];
  invalidCount: number;
  incomeCount: number;
  incomeTotal: number;
  expenseCount: number;
  expenseTotal: number;
  adjustmentCount: number;
} {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const valid: ParsedBulkItem[] = [];
  let invalidCount = 0;
  let incomeCount = 0;
  let incomeTotal = 0;
  let expenseCount = 0;
  let expenseTotal = 0;
  let adjustmentCount = 0;

  for (const line of lines) {
    const rawParts = line.split(/\s+/);
    if (rawParts.length < 2) {
      invalidCount++;
      continue;
    }

    let direction: BulkDirection = defaultDirection;
    let directionExplicit = false;
    let category: ExpenseCategoryCode = defaultCategory;
    let account: AccountType = defaultAccount;
    let incomeTag: IncomeTag = 'Lainnya';

    // Ekstrak token kata kunci opsional di sisi kanan atau awal
    const remaining = [...rawParts];

    // Cek kata kunci arah di awal baris (mis. "masuk bonus 500rb")
    const firstLower = remaining[0].toLowerCase();
    if (remaining.length > 2 && INCOME_KEYWORDS.has(firstLower)) {
      direction = 'income';
      directionExplicit = true;
      if (firstLower === 'gaji') incomeTag = 'Gaji';
      remaining.shift();
    } else if (remaining.length > 2 && EXPENSE_KEYWORDS.has(firstLower)) {
      direction = 'expense';
      directionExplicit = true;
      remaining.shift();
    }

    // Cek hingga 3 token opsional di sisi kanan ([kategori] [akun] [masuk/keluar/gaji])
    for (let i = 0; i < 3; i++) {
      if (remaining.length <= 2) break;
      const last = remaining[remaining.length - 1].toLowerCase();
      if (last in ACCOUNT_ALIAS) {
        account = ACCOUNT_ALIAS[last];
        remaining.pop();
      } else if (last in CATEGORY_ALIAS) {
        category = CATEGORY_ALIAS[last];
        remaining.pop();
      } else if (INCOME_KEYWORDS.has(last)) {
        direction = 'income';
        directionExplicit = true;
        if (last === 'gaji') incomeTag = 'Gaji';
        remaining.pop();
      } else if (EXPENSE_KEYWORDS.has(last)) {
        direction = 'expense';
        directionExplicit = true;
        remaining.pop();
      } else {
        break;
      }
    }

    if (remaining.length < 2) {
      invalidCount++;
      continue;
    }

    const amountToken = remaining.pop()!;
    const parsedAmt = parseBulkAmount(amountToken);
    const title = remaining.join(' ').trim();

    if (!parsedAmt || !title) {
      invalidCount++;
      continue;
    }

    // Override arah jika nominal pakai tanda + (atau - saat default Pemasukan)
    if (parsedAmt.hasPlus) {
      direction = 'income';
    } else if (parsedAmt.hasMinus && !directionExplicit) {
      direction = 'expense';
    }

    if (title.toLowerCase().includes('gaji') && direction === 'income') {
      incomeTag = 'Gaji';
    }

    if (category === 'Slh') {
      const signed = parsedAmt.hasMinus ? -parsedAmt.amount : parsedAmt.amount;
      valid.push({
        txType: 'adjustment',
        title,
        amount: signed,
        category: 'Slh',
        account,
      });
      adjustmentCount++;
    } else if (direction === 'income') {
      valid.push({
        txType: 'income',
        title,
        amount: parsedAmt.amount,
        incomeTag,
        account,
      });
      incomeCount++;
      incomeTotal += parsedAmt.amount;
    } else {
      valid.push({
        txType: 'expense',
        title,
        amount: parsedAmt.amount,
        category,
        account,
      });
      expenseCount++;
      expenseTotal += parsedAmt.amount;
    }
  }

  return {
    valid,
    invalidCount,
    incomeCount,
    incomeTotal,
    expenseCount,
    expenseTotal,
    adjustmentCount,
  };
}

export function TransactionSheet({
  editingTx,
  presetTx = null,
  presets = [],
  sinkingFunds = [],
  onOpenManagePresets,
  isAutoLocked = false,
  defaultDate,
  onUnlockAutoDay,
  onClose,
  onSave,
  onSaveBulk,
  onDelete,
}: TransactionSheetProps) {
  const seed = editingTx ?? presetTx;
  const bulkTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [inputMode, setInputMode] = useState<InputMode>('single');
  const [bulkDirection, setBulkDirection] = useState<BulkDirection>('expense');
  const [bulkText, setBulkText] = useState<string>('');
  const [type, setType] = useState<TransactionType>(() => seed?.type ?? 'expense');
  const [date, setDate] = useState<string>(() => editingTx?.date ?? defaultDate ?? getTodayISO());
  const [title, setTitle] = useState<string>(() => seed?.title ?? '');
  const [amountDraft, setAmountDraft] = useState<string>(() =>
    seed && seed.amount !== 0 ? String(Math.abs(seed.amount)) : ''
  );
  const [account, setAccount] = useState<AccountType>(() => seed?.account ?? 'wallet');
  const [category, setCategory] = useState<ExpenseCategoryCode>(() => seed?.category ?? 'Kns');
  const [incomeTag, setIncomeTag] = useState<IncomeTag>(() => seed?.incomeTag ?? 'Lainnya');
  const [linkedTargetId, setLinkedTargetId] = useState<string>(() => seed?.linkedTargetId ?? '');
  const [isLocked, setIsLocked] = useState<boolean>(() => editingTx?.isLocked ?? false);
  const [autoLockDismissed, setAutoLockDismissed] = useState<boolean>(false);
  const effectivelyLocked = isLocked || (isAutoLocked && !autoLockDismissed);
  const [adjustmentSign] = useState<1 | -1>(() => (seed && seed.amount < 0 ? -1 : 1));
  const [errorMsg, setErrorMsg] = useState<string>('');

  const handleSelectTarget = (nextId: string) => {
    setLinkedTargetId(nextId);
    if (nextId) {
      setCategory('Tab');
      if (!title.trim()) {
        const target = sinkingFunds.find((f) => f.id === nextId);
        if (target) setTitle(`Tabungan · ${target.nama}`);
      }
    } else if (category === 'Tab') {
      setCategory('Kns');
    }
  };

  const handleApplyPreset = (preset: TransactionPreset) => {
    setType(preset.type);
    setTitle(preset.title);
    setAmountDraft(preset.amount && preset.amount > 0 ? String(preset.amount) : '');
    if (preset.type === 'expense' && preset.category) {
      setCategory(preset.category);
    }
    if (preset.type === 'income' && preset.incomeTag) {
      setIncomeTag(preset.incomeTag);
    }
    setAccount(preset.account);
    setErrorMsg('');
  };

  const bulkPreview = useMemo(
    () => parseBulkLines(bulkText, bulkDirection, category, account),
    [bulkText, bulkDirection, category, account]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleInsertChip = (keyword: string) => {
    const el = bulkTextareaRef.current;
    setErrorMsg('');

    setBulkText((prev) => {
      if (!el) {
        if (!prev) return `${keyword} `;
        return prev.endsWith(' ') || prev.endsWith('\n')
          ? `${prev}${keyword} `
          : `${prev} ${keyword} `;
      }
      const start = el.selectionStart ?? prev.length;
      const end = el.selectionEnd ?? prev.length;
      const before = prev.slice(0, start);
      const after = prev.slice(end);
      const needLeadingSpace = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n');
      const needTrailingSpace = after.length === 0 || (!after.startsWith(' ') && !after.startsWith('\n'));
      const insertion = `${needLeadingSpace ? ' ' : ''}${keyword}${needTrailingSpace ? ' ' : ''}`;
      const next = before + insertion + after;

      requestAnimationFrame(() => {
        if (bulkTextareaRef.current) {
          const caret = before.length + insertion.length;
          bulkTextareaRef.current.focus();
          bulkTextareaRef.current.setSelectionRange(caret, caret);
        }
      });

      return next;
    });
  };

  const handleAmountChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '');
    setAmountDraft(digitsOnly);
    if (errorMsg) setErrorMsg('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!editingTx && inputMode === 'bulk') {
      if (bulkPreview.valid.length === 0) {
        setErrorMsg('Belum ada baris valid. Contoh: Kopi 18000 konsumsi wallet');
        return;
      }
      const payloads: Omit<Transaction, 'id' | 'createdAt'>[] = bulkPreview.valid.map((item) => ({
        date,
        type: item.txType,
        title: item.title,
        amount: item.amount,
        account: item.account,
        category: item.txType === 'income' ? undefined : item.category,
        incomeTag: item.txType === 'income' ? item.incomeTag : undefined,
        isLocked: false,
      }));
      if (onSaveBulk) {
        onSaveBulk(payloads);
      } else {
        for (const p of payloads) onSave(p);
      }
      onClose();
      return;
    }

    const parsedAmount = Number(amountDraft.replace(/\D/g, '')) || 0;
    if (parsedAmount <= 0) {
      setErrorMsg('Harga / nominal harus lebih besar dari 0.');
      return;
    }

    const cleanTitle =
      title.trim() ||
      (type === 'withdrawal'
        ? 'Tarik Tunai ATM'
        : type === 'income'
          ? `Pemasukan ${incomeTag}`
          : type === 'adjustment'
            ? 'Penyesuaian Selisih Kas'
            : USER_EXPENSE_CATEGORIES.find((c) => c.code === category)?.label ?? 'Pengeluaran');

    const finalAmount = type === 'adjustment' ? parsedAmount * adjustmentSign : parsedAmount;

    onSave(
      {
        date,
        type,
        title: cleanTitle,
        amount: finalAmount,
        account: type === 'withdrawal' ? undefined : type === 'adjustment' ? 'wallet' : account,
        category:
          type === 'expense'
            ? linkedTargetId
              ? 'Tab'
              : category
            : type === 'adjustment'
              ? 'Slh'
              : undefined,
        incomeTag: type === 'income' ? incomeTag : undefined,
        ...(type === 'expense' && linkedTargetId ? { linkedTargetId } : {}),
        isLocked,
      },
      editingTx?.id
    );
    onClose();
  };

  const typeOptions: { value: TransactionType; label: string }[] = [
    { value: 'expense', label: 'Keluar' },
    { value: 'income', label: 'Masuk' },
    { value: 'withdrawal', label: 'Tarik Tunai' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#142323]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] max-h-[92dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
        {/* Header Ringkas */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-4 pt-2.5 pb-2.5 border-b border-[rgba(17,24,39,0.06)]">
          <div
            aria-hidden="true"
            className="w-9 h-1 rounded-full bg-[#D1DBD8] mx-auto mb-2 sm:hidden"
          />
          <div className="flex items-center justify-between gap-2">
          <h2 id="sheet-title" className="text-[15px] font-bold text-[#142323] truncate">
            {editingTx ? 'Edit Transaksi' : 'Catat Transaksi'}
          </h2>
          <div className="flex items-center gap-1.5 shrink-0">
            {!editingTx && (
              <div
                role="tablist"
                aria-label="Mode input transaksi"
                className="inline-flex items-center bg-[#F4F7F6] p-0.5 rounded-full"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === 'single'}
                  onClick={() => {
                    setInputMode('single');
                    setErrorMsg('');
                  }}
                  className={`px-3 h-7 rounded-full text-[11px] font-semibold transition-colors ${
                    inputMode === 'single' ? 'bg-[#005C47] text-white' : 'text-[#4B5D5C]'
                  }`}
                >
                  Satuan
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === 'bulk'}
                  onClick={() => {
                    setInputMode('bulk');
                    setErrorMsg('');
                  }}
                  className={`px-3 h-7 rounded-full text-[11px] font-semibold transition-colors ${
                    inputMode === 'bulk' ? 'bg-[#005C47] text-white' : 'text-[#4B5D5C]'
                  }`}
                >
                  Bulk
                </button>
              </div>
            )}

            {editingTx && (
              <button
                type="button"
                onClick={() => {
                  if (effectivelyLocked && isAutoLocked && !autoLockDismissed) {
                    setAutoLockDismissed(true);
                    onUnlockAutoDay?.(editingTx.date);
                  } else {
                    setIsLocked((prev) => !prev);
                  }
                }}
                className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-full text-[11px] font-semibold ${
                  effectivelyLocked
                    ? 'bg-[#ECFDF3] text-[#005C47]'
                    : 'bg-[#F4F7F6] text-[#4B5D5C]'
                }`}
                aria-label={effectivelyLocked ? 'Buka kunci transaksi' : 'Kunci transaksi'}
              >
                {effectivelyLocked ? (
                  <>
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    <span>Terkunci</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-3 h-3" aria-hidden="true" />
                    <span>Terbuka</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#4B5D5C] hover:bg-[#F4F7F6]"
              aria-label="Tutup form"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="px-4 pt-3 pb-2 space-y-2.5">
          {!editingTx && inputMode === 'bulk' ? (
            /* Mode Bulk Input (grouped inset iOS + soft-polished-ui + mars-sparkling) */
            <div className="space-y-3">
              {/* Toggle Arah Default & Akun Default (seragam, tenang, tanpa tabrakan warna) */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
                    Arah Default
                  </span>
                  <div className="grid grid-cols-2 gap-0.5 bg-[#F4F7F6] p-0.5 rounded-full h-9">
                    <button
                      type="button"
                      onClick={() => setBulkDirection('expense')}
                      className={`rounded-full text-[11px] font-semibold transition-all ${
                        bulkDirection === 'expense'
                          ? 'bg-white text-[#142323] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                          : 'text-[#4B5D5C]'
                      }`}
                    >
                      Keluar
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkDirection('income')}
                      className={`rounded-full text-[11px] font-semibold transition-all ${
                        bulkDirection === 'income'
                          ? 'bg-white text-[#005C47] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                          : 'text-[#4B5D5C]'
                      }`}
                    >
                      Masuk
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
                    Akun Default
                  </span>
                  <div className="grid grid-cols-2 gap-0.5 bg-[#F4F7F6] p-0.5 rounded-full h-9">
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

              {/* Tanggal dalam satu grouped inset row */}
              <div className="rounded-2xl bg-[#F4F7F6] border border-[rgba(17,24,39,0.06)] px-3.5 py-2 flex items-center justify-between gap-3">
                <label
                  htmlFor="bulk-date-btn"
                  className="text-[13px] font-semibold text-[#142323] shrink-0"
                >
                  Tanggal
                </label>
                <div className="w-[140px] shrink-0">
                  <CompactDatePicker id="bulk-date-btn" value={date} onChange={setDate} />
                </div>
              </div>

              {/* Textarea Bulk Input (radius seragam rounded-2xl, 16px anti-zoom iOS) */}
              <div>
                <textarea
                  ref={bulkTextareaRef}
                  id="bulk-textarea"
                  rows={4}
                  value={bulkText}
                  onChange={(e) => {
                    setBulkText(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder={
                    'Nasi goreng 25000 konsumsi wallet\nBensin 50rb transport mbank\nBonus +250rb mbank masuk'
                  }
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[#005C47]/15 bg-[#F7FAF9] text-[16px] text-[#142323] placeholder:text-[#8DA09C] leading-snug focus:bg-white focus:border-[#005C47]/45 focus:ring-2 focus:ring-[#005C47]/15 focus:outline-none resize-none transition-colors"
                />
                {errorMsg && (
                  <p className="mt-1 px-1 text-[11px] font-medium text-[#A63B30]">{errorMsg}</p>
                )}
              </div>

              {/* Bar Chip Referensi Kata Kunci (pill seragam, ritme spacing konsisten) */}
              <div className="space-y-1.5">
                <span className="block px-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#6B7E7B]">
                  Sisipkan kata kunci
                </span>
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {BULK_QUICK_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => handleInsertChip(chip.insert)}
                      className="px-3 h-8 rounded-full border border-[rgba(17,24,39,0.06)] bg-[#F4F7F6] hover:bg-[#ECFDF3] hover:text-[#005C47] text-[11px] font-semibold text-[#142323] whitespace-nowrap shrink-0 active:scale-95 transition-colors"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Status ringkas non-input + daftar preview saat ada baris valid */}
              <div className="space-y-2">
                <div className="px-1 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[#4B5D5C] tabular-nums">
                  <span>
                    <strong className="font-semibold text-[#142323]">
                      {bulkPreview.valid.length} valid
                    </strong>
                    {bulkPreview.invalidCount > 0 && (
                      <span className="text-[#A63B30] font-medium">
                        {' '}· {bulkPreview.invalidCount} dilewati
                      </span>
                    )}
                    {bulkPreview.valid.length === 0 && bulkPreview.invalidCount === 0 && (
                      <span className="text-[#6B7E7B]"> · format: nama nominal</span>
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    {bulkPreview.incomeCount > 0 && (
                      <span className="font-semibold text-[#005C47]">
                        +{formatIDR(bulkPreview.incomeTotal)}
                      </span>
                    )}
                    {bulkPreview.expenseCount > 0 && (
                      <span className="font-semibold text-[#A63B30]">
                        -{formatIDR(bulkPreview.expenseTotal)}
                      </span>
                    )}
                    {bulkPreview.adjustmentCount > 0 && (
                      <span className="font-medium text-[#4B5D5C]">
                        {bulkPreview.adjustmentCount} selisih
                      </span>
                    )}
                  </div>
                </div>

                {bulkPreview.valid.length > 0 && (
                  <div className="max-h-28 overflow-y-auto rounded-2xl bg-[#F7FAF9] border border-[rgba(17,24,39,0.06)] px-3 divide-y divide-[rgba(17,24,39,0.06)]">
                    {bulkPreview.valid.map((item, idx) => {
                      const isInc = item.txType === 'income';
                      const isAdj = item.txType === 'adjustment';
                      const cat = item.category ? getCategoryMeta(item.category) : null;
                      const token = item.category ? getCategoryColor(item.category) : null;
                      return (
                        <div
                          key={`${item.title}-${idx}`}
                          className="py-2 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-medium text-[#142323] truncate">
                              {item.title}
                            </span>
                            {isInc ? (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#ECFDF3] text-[#005C47] text-[9px] font-semibold shrink-0">
                                {item.incomeTag ?? 'Masuk'}
                              </span>
                            ) : (
                              token &&
                              cat && (
                                <span
                                  style={{ backgroundColor: token.softBg, color: token.softText }}
                                  className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold shrink-0"
                                >
                                  {cat.shortLabel}
                                </span>
                              )
                            )}
                            <span className="text-[10px] text-[#4B5D5C] shrink-0">
                              {item.account === 'mbank' ? 'MBank' : 'Wallet'}
                            </span>
                          </div>
                          <span
                            className={`font-semibold tabular-nums shrink-0 ${
                              isAdj
                                ? 'text-[#495D5A]'
                                : isInc
                                  ? 'text-[#005C47]'
                                  : 'text-[#A63B30]'
                            }`}
                          >
                            {isInc ? '+' : isAdj && item.amount >= 0 ? '+' : '-'}
                            {formatIDR(Math.abs(item.amount))}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={bulkPreview.valid.length === 0}
                className="w-full h-11 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-sm font-semibold active:scale-[0.98] transition-colors disabled:opacity-50"
              >
                Simpan Semua ({bulkPreview.valid.length})
              </button>
            </div>
          ) : (
            /* Mode Satuan */
            <>
              {/* Quick Presets kustom dari tx_presets_v1 + shortcut + Atur */}
              {!editingTx && (
                <div className="space-y-1">
                  <span className="block px-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#6B7E7B]">
                    Quick Presets
                  </span>
                  <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {presets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleApplyPreset(preset)}
                        className="px-3 h-8 rounded-full bg-[#F4F7F6] border border-[rgba(17,24,39,0.06)] hover:bg-[#ECFDF3] hover:text-[#005C47] text-[11px] font-semibold text-[#142323] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 tabular-nums active:scale-95 transition-colors"
                      >
                        <span className="max-w-[112px] truncate">{preset.title}</span>
                        {preset.amount ? (
                          <span className="text-[#4B5D5C] font-medium">
                            {formatCompactIDR(preset.amount)}
                          </span>
                        ) : null}
                      </button>
                    ))}
                    {onOpenManagePresets && (
                      <button
                        type="button"
                        onClick={onOpenManagePresets}
                        className="px-3 h-8 rounded-full bg-white border border-[#005C47]/20 text-[#005C47] hover:bg-[#ECFDF3] text-[11px] font-semibold whitespace-nowrap shrink-0 active:scale-95 transition-colors"
                      >
                        + Atur
                      </button>
                    )}
                  </div>
                </div>
              )}

              {effectivelyLocked && (
                <div className="rounded-xl bg-[#FCEFEB] px-3 py-2 text-[11px] font-medium text-[#A63B30]">
                  {isAutoLocked && !autoLockDismissed && !isLocked
                    ? 'Hari lewat terkunci otomatis. Tekan Terkunci di kanan atas jika perlu membuka sementara.'
                    : 'Transaksi ini terkunci. Buka kunci di kanan atas untuk mengubah atau menghapus.'}
                </div>
              )}

              {/* Pemilih Tipe Transaksi */}
              {type !== 'adjustment' ? (
                <div className="grid grid-cols-3 gap-1 bg-[#F4F7F6] p-1 rounded-full">
                  {typeOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={effectivelyLocked}
                      onClick={() => setType(opt.value)}
                      className={`h-9 rounded-full text-xs font-semibold transition-colors ${
                        type === opt.value
                          ? 'bg-[#005C47] text-white'
                          : 'text-[#4B5D5C] hover:text-[#142323]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl bg-[#E6ECEA] px-3.5 py-2 text-xs font-semibold text-[#1F3330]">
                  Tipe: Penyesuaian Selisih Kas (Slh) pada Wallet
                </div>
              )}

              {/* Nama dulu, baru Harga (semua input >= 16px cegah auto-zoom Safari iOS) */}
              <div className="grid grid-cols-1 gap-2">
                <div>
                  <label htmlFor="tx-title" className="block text-[11px] font-semibold text-[#4B5D5C] mb-1">
                    Nama / Keterangan
                  </label>
                  <input
                    id="tx-title"
                    type="text"
                    disabled={effectivelyLocked}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      type === 'withdrawal'
                        ? 'Tarik Tunai ATM'
                        : type === 'income'
                          ? 'Gaji bulanan / Bonus'
                          : 'Contoh: Makan siang'
                    }
                    className="w-full px-3.5 h-10 rounded-full border border-[#005C47]/15 bg-[#F7FAF9] text-[16px] text-[#142323] focus:bg-white focus:border-[#005C47]/45 focus:ring-2 focus:ring-[#005C47]/15 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label htmlFor="tx-amount" className="block text-[11px] font-semibold text-[#4B5D5C] mb-1">
                    Harga / Nominal (Rp)
                  </label>
                  <div className="h-10 px-3.5 rounded-full border border-[#005C47]/15 bg-[#F7FAF9] flex items-center gap-1.5 transition-colors focus-within:bg-white focus-within:border-[#005C47]/45 focus-within:ring-2 focus-within:ring-[#005C47]/15">
                    <span
                      aria-hidden="true"
                      className="text-xs font-semibold text-[#6B7E7B] select-none shrink-0"
                    >
                      Rp
                    </span>
                    <input
                      id="tx-amount"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      disabled={effectivelyLocked}
                      value={amountDraft}
                      onChange={(e) => handleAmountChange(e.target.value)}
                      placeholder="0"
                      className="w-full min-w-0 bg-transparent text-[16px] font-bold text-[#142323] tabular-nums placeholder:text-[#9AA8A5] focus:outline-none disabled:opacity-60"
                    />
                  </div>
                  {errorMsg && <p className="mt-1 text-[11px] font-medium text-[#C45246]">{errorMsg}</p>}
                </div>
              </div>

              {/* Grid Ringkas Tanggal & Akun */}
              <div className="grid grid-cols-2 gap-2 items-end">
                <div>
                  <label htmlFor="tx-date-btn" className="block text-[11px] font-semibold text-[#4B5D5C] mb-1">
                    Tanggal
                  </label>
                  <CompactDatePicker
                    id="tx-date-btn"
                    value={date}
                    disabled={effectivelyLocked}
                    onChange={setDate}
                  />
                </div>

                {(type === 'expense' || type === 'income') && (
                  <div>
                    <span className="block text-[11px] font-semibold text-[#4B5D5C] mb-1">Akun</span>
                    <div className="grid grid-cols-2 gap-0.5 bg-[#F4F7F6] p-0.5 rounded-full h-10">
                      <button
                        type="button"
                        disabled={effectivelyLocked}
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
                        disabled={effectivelyLocked}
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
                )}

                {type === 'withdrawal' && (
                  <div className="rounded-full bg-[#F4F7F6] px-3.5 h-10 flex items-center text-[11px] font-medium text-[#4B5D5C]">
                    <span>MBank → Wallet</span>
                  </div>
                )}
              </div>

              {/* Pintu 1: Tambah ke Target (opsional, otomatis set kategori Tabungan) */}
              {type === 'expense' && sinkingFunds.length > 0 && (
                <div>
                  <label
                    htmlFor="tx-linked-target"
                    className="block text-[11px] font-semibold text-[#4B5D5C] mb-1"
                  >
                    Tambah ke Target (Opsional)
                  </label>
                  <div className="relative">
                    <select
                      id="tx-linked-target"
                      disabled={effectivelyLocked}
                      value={linkedTargetId}
                      onChange={(e) => handleSelectTarget(e.target.value)}
                      className="w-full h-10 pl-3.5 pr-10 rounded-full border border-[#005C47]/15 bg-[#F7FAF9] text-[16px] sm:text-sm font-medium text-[#142323] appearance-none truncate focus:bg-white focus:border-[#005C47]/45 focus:ring-2 focus:ring-[#005C47]/15 focus:outline-none transition-colors disabled:opacity-60"
                    >
                      <option value="">Tidak ada</option>
                      {sinkingFunds.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.nama}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="w-4 h-4 text-[#6B7E7B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                  </div>
                  {linkedTargetId && (
                    <p className="mt-1 px-1 text-[10px] font-medium text-[#005C47]">
                      Otomatis dicatat sebagai kategori Tabungan · di luar Total keluar Insight.
                    </p>
                  )}
                </div>
              )}

              {/* Kategori Pengeluaran */}
              {type === 'expense' && !linkedTargetId && (
                <div>
                  <span className="block text-[11px] font-semibold text-[#4B5D5C] mb-1.5">Kategori</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {USER_EXPENSE_CATEGORIES.map((cat) => {
                      const active = category === cat.code;
                      const token = getCategoryColor(cat.code);
                      return (
                        <button
                          key={cat.code}
                          type="button"
                          disabled={effectivelyLocked}
                          aria-pressed={active}
                          onClick={() => setCategory(cat.code)}
                          style={
                            active
                              ? { backgroundColor: token.solidBg, color: token.solidText }
                              : { backgroundColor: token.softBg, color: token.softText }
                          }
                          className="flex items-center gap-2 px-3 h-9 rounded-full text-left text-[11px] font-semibold transition-transform active:scale-95 disabled:opacity-60"
                        >
                          <CategoryIcon type="expense" category={cat.code} className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{cat.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tag Pemasukan */}
              {type === 'income' && (
                <div>
                  <span className="block text-[11px] font-semibold text-[#4B5D5C] mb-1.5">Tag Pemasukan</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['Gaji', 'Lainnya'] as IncomeTag[]).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        disabled={effectivelyLocked}
                        onClick={() => setIncomeTag(tag)}
                        className={`h-9 rounded-full text-xs font-semibold transition-colors ${
                          incomeTag === tag
                            ? 'bg-[#005C47] text-white'
                            : 'bg-[#F4F7F6] text-[#4B5D5C]'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Tombol Aksi */}
              <div className="pt-1 flex items-center gap-2">
                {editingTx && (
                  <button
                    type="button"
                    disabled={effectivelyLocked}
                    onClick={() => {
                      onDelete(editingTx.id);
                      onClose();
                    }}
                    className="h-11 px-4 rounded-full bg-[#FCEFEB] text-[#A63B30] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    aria-label="Hapus transaksi"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Hapus</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={effectivelyLocked}
                  className="flex-1 h-11 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-sm font-semibold active:scale-[0.98] transition-colors disabled:opacity-50"
                >
                  Simpan Transaksi
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
