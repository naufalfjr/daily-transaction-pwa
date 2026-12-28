import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Trash2, Unlock, X } from 'lucide-react';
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
import { formatIDR, getTodayISO } from '../utils/ledger';
import { CategoryIcon } from './CategoryIcon';
import { CompactDatePicker } from './CompactDatePicker';

interface TransactionSheetProps {
  editingTx: Transaction | null;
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
  isAutoLocked = false,
  defaultDate,
  onUnlockAutoDay,
  onClose,
  onSave,
  onSaveBulk,
  onDelete,
}: TransactionSheetProps) {
  const bulkTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [inputMode, setInputMode] = useState<InputMode>('single');
  const [bulkDirection, setBulkDirection] = useState<BulkDirection>('expense');
  const [bulkText, setBulkText] = useState<string>('');
  const [type, setType] = useState<TransactionType>(() => editingTx?.type ?? 'expense');
  const [date, setDate] = useState<string>(() => editingTx?.date ?? defaultDate ?? getTodayISO());
  const [title, setTitle] = useState<string>(() => editingTx?.title ?? '');
  const [amountDraft, setAmountDraft] = useState<string>(() =>
    editingTx && editingTx.amount !== 0 ? String(Math.abs(editingTx.amount)) : ''
  );
  const [account, setAccount] = useState<AccountType>(() => editingTx?.account ?? 'wallet');
  const [category, setCategory] = useState<ExpenseCategoryCode>(() => editingTx?.category ?? 'Kns');
  const [incomeTag, setIncomeTag] = useState<IncomeTag>(() => editingTx?.incomeTag ?? 'Lainnya');
  const [isLocked, setIsLocked] = useState<boolean>(() => editingTx?.isLocked ?? false);
  const [autoLockDismissed, setAutoLockDismissed] = useState<boolean>(false);
  const effectivelyLocked = isLocked || (isAutoLocked && !autoLockDismissed);
  const [adjustmentSign] = useState<1 | -1>(() => (editingTx && editingTx.amount < 0 ? -1 : 1));
  const [errorMsg, setErrorMsg] = useState<string>('');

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
        category: type === 'expense' ? category : type === 'adjustment' ? 'Slh' : undefined,
        incomeTag: type === 'income' ? incomeTag : undefined,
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

      <div className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl max-h-[92dvh] overflow-y-auto pb-[max(0.875rem,env(safe-area-inset-bottom,0px))]">
        {/* Header Ringkas */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-4 pt-3 pb-2.5 border-b border-[#DCE5E3] flex items-center justify-between gap-2">
          <h2 id="sheet-title" className="text-[15px] font-bold text-[#142323] truncate">
            {editingTx ? 'Edit Transaksi' : 'Catat Transaksi'}
          </h2>
          <div className="flex items-center gap-1.5 shrink-0">
            {!editingTx && (
              <div
                role="tablist"
                aria-label="Mode input transaksi"
                className="inline-flex items-center bg-[#F1F6F5] p-0.5 rounded-xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === 'single'}
                  onClick={() => {
                    setInputMode('single');
                    setErrorMsg('');
                  }}
                  className={`px-2.5 min-h-[28px] rounded-lg text-[11px] font-semibold transition-colors ${
                    inputMode === 'single' ? 'bg-white text-[#008C8D]' : 'text-[#4B5D5C]'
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
                  className={`px-2.5 min-h-[28px] rounded-lg text-[11px] font-semibold transition-colors ${
                    inputMode === 'bulk' ? 'bg-white text-[#008C8D]' : 'text-[#4B5D5C]'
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
                className={`inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-xl text-[11px] font-semibold ${
                  effectivelyLocked
                    ? 'bg-[#DDF1EB] text-[#005C47]'
                    : 'bg-[#F1F6F5] text-[#4B5D5C]'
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
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-[#4B5D5C] hover:bg-[#F1F6F5]"
              aria-label="Tutup form"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="px-4 pt-3 pb-2 space-y-2.5">
          {!editingTx && inputMode === 'bulk' ? (
            /* Mode Bulk Input */
            <div className="space-y-2.5">
              {/* Toggle Arah Default & Akun Default */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="block text-[11px] font-semibold text-[#4B5D5C] mb-1">
                    Arah Default
                  </span>
                  <div className="grid grid-cols-2 gap-1 bg-[#F1F6F5] p-0.5 rounded-xl min-h-[38px]">
                    <button
                      type="button"
                      onClick={() => setBulkDirection('expense')}
                      className={`rounded-lg text-[11px] font-bold transition-colors ${
                        bulkDirection === 'expense'
                          ? 'bg-[#C45246] text-white'
                          : 'text-[#4B5D5C]'
                      }`}
                    >
                      Pengeluaran
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkDirection('income')}
                      className={`rounded-lg text-[11px] font-bold transition-colors ${
                        bulkDirection === 'income'
                          ? 'bg-[#008C8D] text-white'
                          : 'text-[#4B5D5C]'
                      }`}
                    >
                      Pemasukan
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-semibold text-[#4B5D5C] mb-1">
                    Akun Default
                  </span>
                  <div className="grid grid-cols-2 gap-1 bg-[#F1F6F5] p-0.5 rounded-xl min-h-[38px]">
                    <button
                      type="button"
                      onClick={() => setAccount('wallet')}
                      className={`rounded-lg text-[11px] font-bold transition-colors ${
                        account === 'wallet' ? 'bg-[#E0F354] text-[#142219]' : 'text-[#4B5D5C]'
                      }`}
                    >
                      Wallet
                    </button>
                    <button
                      type="button"
                      onClick={() => setAccount('mbank')}
                      className={`rounded-lg text-[11px] font-bold transition-colors ${
                        account === 'mbank' ? 'bg-[#005C47] text-white' : 'text-[#4B5D5C]'
                      }`}
                    >
                      MBank
                    </button>
                  </div>
                </div>
              </div>

              {/* Tanggal */}
              <div className="flex items-center gap-2">
                <label
                  htmlFor="bulk-date-btn"
                  className="text-[11px] font-semibold text-[#4B5D5C] shrink-0"
                >
                  Tanggal:
                </label>
                <div className="flex-1 min-w-0">
                  <CompactDatePicker id="bulk-date-btn" value={date} onChange={setDate} />
                </div>
              </div>

              {/* Textarea Bulk Input (16px anti-zoom iOS) */}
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
                  className="w-full px-3 py-2 rounded-xl border border-[#DCE5E3] bg-[#F6FAF9] text-[16px] text-[#142323] leading-snug focus:bg-white focus:border-[#008C8D] focus:outline-none resize-none"
                />
                {errorMsg && (
                  <p className="mt-1 text-[11px] font-medium text-[#C45246]">{errorMsg}</p>
                )}
              </div>

              {/* Bar Chip Referensi Kata Kunci (tap untuk sisipkan) */}
              <div className="space-y-1">
                <span className="block text-[10px] font-semibold text-[#4B5D5C]">
                  Tap untuk menyisipkan kata kunci:
                </span>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {BULK_QUICK_CHIPS.map((chip) => {
                    const catColor = chip.catCode ? getCategoryColor(chip.catCode) : null;
                    const style = catColor
                      ? { backgroundColor: catColor.softBg, color: catColor.softText }
                      : undefined;
                    const extraClass = catColor
                      ? ''
                      : chip.kind === 'dir'
                        ? 'bg-[#DDF1EB] text-[#005C47]'
                        : chip.insert === 'wallet'
                          ? 'bg-[#E0F354]/55 text-[#142219]'
                          : 'bg-[#005C47]/12 text-[#005C47]';

                    return (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => handleInsertChip(chip.insert)}
                        style={style}
                        className={`px-2 py-1 min-h-[28px] rounded-lg text-[10px] font-semibold whitespace-nowrap shrink-0 active:scale-95 transition-transform ${extraClass}`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Preview Per Arah & Total */}
              <div className="rounded-xl bg-[#F1F6F5] p-2.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                  <span className="font-semibold text-[#142323]">
                    {bulkPreview.valid.length} valid
                    {bulkPreview.invalidCount > 0 && (
                      <span className="text-[#C45246] font-medium">
                        {' '}· {bulkPreview.invalidCount} dilewati
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-2 tabular-nums">
                    {bulkPreview.incomeCount > 0 && (
                      <span className="font-bold text-[#005C47]">
                        {bulkPreview.incomeCount} masuk (+{formatIDR(bulkPreview.incomeTotal)})
                      </span>
                    )}
                    {bulkPreview.expenseCount > 0 && (
                      <span className="font-bold text-[#C45246]">
                        {bulkPreview.expenseCount} keluar (-{formatIDR(bulkPreview.expenseTotal)})
                      </span>
                    )}
                    {bulkPreview.adjustmentCount > 0 && (
                      <span className="font-semibold text-[#495D5A]">
                        {bulkPreview.adjustmentCount} selisih
                      </span>
                    )}
                  </div>
                </div>

                {bulkPreview.valid.length > 0 && (
                  <div className="max-h-28 overflow-y-auto divide-y divide-[#DCE5E3]">
                    {bulkPreview.valid.map((item, idx) => {
                      const isInc = item.txType === 'income';
                      const isAdj = item.txType === 'adjustment';
                      const cat = item.category ? getCategoryMeta(item.category) : null;
                      const token = item.category ? getCategoryColor(item.category) : null;
                      return (
                        <div
                          key={`${item.title}-${idx}`}
                          className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-medium text-[#142323] truncate">
                              {item.title}
                            </span>
                            {isInc ? (
                              <span className="px-1.5 py-0.5 rounded bg-[#DDF1EB] text-[#005C47] text-[9px] font-semibold shrink-0">
                                {item.incomeTag ?? 'Masuk'}
                              </span>
                            ) : (
                              token &&
                              cat && (
                                <span
                                  style={{ backgroundColor: token.softBg, color: token.softText }}
                                  className="px-1.5 py-0.5 rounded text-[9px] font-semibold shrink-0"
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
                                  : 'text-[#C45246]'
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
                className="w-full min-h-[44px] rounded-2xl text-sm font-semibold btn-matcha-tactile disabled:opacity-50"
              >
                Simpan Semua ({bulkPreview.valid.length})
              </button>
            </div>
          ) : (
            /* Mode Satuan */
            <>
              {effectivelyLocked && (
                <div className="rounded-xl bg-[#FCEFEB] px-3 py-2 text-[11px] font-medium text-[#A63B30]">
                  {isAutoLocked && !autoLockDismissed && !isLocked
                    ? 'Hari lewat terkunci otomatis. Tekan Terkunci di kanan atas jika perlu membuka sementara.'
                    : 'Transaksi ini terkunci. Buka kunci di kanan atas untuk mengubah atau menghapus.'}
                </div>
              )}

              {/* Pemilih Tipe Transaksi */}
              {type !== 'adjustment' ? (
                <div className="grid grid-cols-3 gap-1 bg-[#F1F6F5] p-1 rounded-xl">
                  {typeOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={effectivelyLocked}
                      onClick={() => setType(opt.value)}
                      className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                        type === opt.value
                          ? 'bg-[#008C8D] text-white'
                          : 'text-[#4B5D5C] hover:text-[#142323]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl bg-[#E6ECEA] px-3 py-2 text-xs font-semibold text-[#1F3330]">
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
                    className="w-full px-3 py-2 min-h-[42px] rounded-xl border border-[#DCE5E3] bg-[#F6FAF9] text-[16px] text-[#142323] focus:bg-white focus:border-[#008C8D] focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label htmlFor="tx-amount" className="block text-[11px] font-semibold text-[#4B5D5C] mb-1">
                    Harga / Nominal (Rp)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[14px] font-semibold text-[#4B5D5C]">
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
                      className="w-full pl-9 pr-3 py-2 min-h-[42px] rounded-xl border border-[#DCE5E3] bg-[#F6FAF9] text-[16px] font-bold text-[#142323] tabular-nums focus:bg-white focus:border-[#008C8D] focus:outline-none disabled:opacity-60"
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
                    <div className="grid grid-cols-2 gap-1 bg-[#F1F6F5] p-0.5 rounded-xl min-h-[40px]">
                      <button
                        type="button"
                        disabled={effectivelyLocked}
                        onClick={() => setAccount('wallet')}
                        className={`rounded-lg text-[11px] font-bold transition-colors ${
                          account === 'wallet'
                            ? 'bg-[#E0F354] text-[#142219]'
                            : 'text-[#4B5D5C]'
                        }`}
                      >
                        Wallet
                      </button>
                      <button
                        type="button"
                        disabled={effectivelyLocked}
                        onClick={() => setAccount('mbank')}
                        className={`rounded-lg text-[11px] font-bold transition-colors ${
                          account === 'mbank'
                            ? 'bg-[#005C47] text-white'
                            : 'text-[#4B5D5C]'
                        }`}
                      >
                        MBank
                      </button>
                    </div>
                  </div>
                )}

                {type === 'withdrawal' && (
                  <div className="rounded-xl bg-[#F1F6F5] px-2.5 py-2 min-h-[40px] flex items-center text-[11px] text-[#4B5D5C]">
                    <span>MBank → Wallet</span>
                  </div>
                )}
              </div>

              {/* Kategori Pengeluaran */}
              {type === 'expense' && (
                <div>
                  <span className="block text-[11px] font-semibold text-[#4B5D5C] mb-1">Kategori</span>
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
                          className="flex items-center gap-2 px-2.5 py-1.5 min-h-[36px] rounded-xl text-left text-[11px] font-semibold transition-transform active:scale-95 disabled:opacity-60"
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
                  <span className="block text-[11px] font-semibold text-[#4B5D5C] mb-1">Tag Pemasukan</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['Gaji', 'Lainnya'] as IncomeTag[]).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        disabled={effectivelyLocked}
                        onClick={() => setIncomeTag(tag)}
                        className={`min-h-[38px] rounded-xl text-xs font-semibold transition-colors ${
                          incomeTag === tag
                            ? 'bg-[#008C8D] text-white'
                            : 'bg-[#F1F6F5] text-[#4B5D5C]'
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
                    className="min-h-[44px] px-3.5 rounded-2xl bg-[#FCEFEB] text-[#A63B30] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    aria-label="Hapus transaksi"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Hapus</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={effectivelyLocked}
                  className="flex-1 min-h-[44px] rounded-2xl text-sm font-semibold btn-matcha-tactile disabled:opacity-50"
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
