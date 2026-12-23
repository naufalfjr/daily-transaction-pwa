import { useEffect, useState } from 'react';
import { Lock, Trash2, Unlock, X } from 'lucide-react';
import { getCategoryColor, USER_EXPENSE_CATEGORIES } from '../constants/categories';
import type {
  AccountType,
  ExpenseCategoryCode,
  IncomeTag,
  Transaction,
  TransactionType,
} from '../types/finance';
import { getTodayISO } from '../utils/ledger';
import { CategoryIcon } from './CategoryIcon';

interface TransactionSheetProps {
  editingTx: Transaction | null;
  defaultDate?: string;
  onClose: () => void;
  onSave: (tx: Omit<Transaction, 'id' | 'createdAt'>, existingId?: string) => void;
  onDelete: (id: string) => void;
}

export function TransactionSheet({
  editingTx,
  defaultDate,
  onClose,
  onSave,
  onDelete,
}: TransactionSheetProps) {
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
  const [adjustmentSign] = useState<1 | -1>(() => (editingTx && editingTx.amount < 0 ? -1 : 1));
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleAmountChange = (raw: string) => {
    // Keep digits only as draft string so iOS numeric keypad has zero leading-zero issues
    const digitsOnly = raw.replace(/\D/g, '');
    setAmountDraft(digitsOnly);
    if (errorMsg) setErrorMsg('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(amountDraft.replace(/\D/g, '')) || 0;
    if (parsedAmount <= 0) {
      setErrorMsg('Nominal harus lebih besar dari 0.');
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E2421]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative w-full max-w-lg bg-[#FFFDF9] rounded-t-3xl sm:rounded-2xl border border-[#E6E0CE] shadow-xl max-h-[90dvh] overflow-y-auto pb-safe-sheet">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-5 pt-4 pb-3 border-b border-[#ECE6D6] flex items-center justify-between">
          <h2 id="sheet-title" className="text-base font-semibold text-[#1E2421]">
            {editingTx ? 'Edit Transaksi' : 'Catat Transaksi'}
          </h2>
          <div className="flex items-center gap-1.5">
            {editingTx && (
              <button
                type="button"
                onClick={() => setIsLocked((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-xl text-xs font-medium border ${
                  isLocked
                    ? 'bg-[#EAF5F4] border-[#BBDAD8] text-[#0B6362]'
                    : 'bg-[#FAF6EB] border-[#E6E0CE] text-[#525853]'
                }`}
                aria-label={isLocked ? 'Buka kunci transaksi' : 'Kunci transaksi'}
              >
                {isLocked ? (
                  <>
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Terkunci</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Terbuka</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-[#525853] hover:bg-[#F6F3E7]"
              aria-label="Tutup form"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {isLocked && (
            <div className="rounded-xl bg-[#FCEFEB] border border-[#EBC3BC] px-3.5 py-2.5 text-xs text-[#A83D32]">
              Transaksi ini berstatus terkunci. Buka kunci di kanan atas jika ingin mengubah atau menghapus.
            </div>
          )}

          {/* Pemilih Tipe Transaksi */}
          {type !== 'adjustment' ? (
            <div className="grid grid-cols-3 gap-1.5 bg-[#F6F3E7] p-1 rounded-xl">
              {typeOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={isLocked}
                  onClick={() => setType(opt.value)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    type === opt.value
                      ? 'bg-[#FFFDF9] text-[#0B6362] shadow-2xs border border-[#E6E0CE]'
                      : 'text-[#525853] hover:text-[#1E2421]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-xl bg-[#F6F3E7] px-3.5 py-2.5 text-xs font-medium text-[#1E2421]">
              Tipe: Penyesuaian Selisih Kas (Slh) pada Wallet
            </div>
          )}

          {/* Nominal */}
          <div>
            <label htmlFor="tx-amount" className="block text-xs font-medium text-[#525853] mb-1.5">
              Nominal (Rp)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#525853]">
                Rp
              </span>
              <input
                id="tx-amount"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                disabled={isLocked}
                value={amountDraft}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder="0"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#E6E0CE] bg-[#FCF9F2] text-lg font-semibold text-[#1E2421] tabular-nums focus:bg-[#FFFDF9] focus:border-[#0E7C7B] focus:outline-none disabled:opacity-60"
              />
            </div>
            {errorMsg && <p className="mt-1.5 text-xs text-[#A83D32]">{errorMsg}</p>}
          </div>

          {/* Item / Keterangan & Tanggal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="tx-title" className="block text-xs font-medium text-[#525853] mb-1.5">
                Keterangan / Item
              </label>
              <input
                id="tx-title"
                type="text"
                disabled={isLocked}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  type === 'withdrawal'
                    ? 'Tarik Tunai ATM'
                    : type === 'income'
                      ? 'Gaji bulanan / Bonus'
                      : 'Contoh: Makan siang'
                }
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#E6E0CE] bg-[#FCF9F2] text-sm text-[#1E2421] focus:bg-[#FFFDF9] focus:border-[#0E7C7B] focus:outline-none disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-xs font-medium text-[#525853] mb-1.5">
                Tanggal
              </label>
              <input
                id="tx-date"
                type="date"
                disabled={isLocked}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#E6E0CE] bg-[#FCF9F2] text-sm text-[#1E2421] tabular-nums focus:bg-[#FFFDF9] focus:border-[#0E7C7B] focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>

          {/* Akun (untuk expense & income) */}
          {(type === 'expense' || type === 'income') && (
            <div>
              <span className="block text-xs font-medium text-[#525853] mb-1.5">Akun</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => setAccount('wallet')}
                  className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                    account === 'wallet'
                      ? 'bg-[#FBF1E3] border-[#D8C59B] text-[#8A4A12]'
                      : 'bg-[#FFFDF9] border-[#E6E0CE] text-[#525853]'
                  }`}
                >
                  Wallet (Cash)
                </button>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => setAccount('mbank')}
                  className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                    account === 'mbank'
                      ? 'bg-[#EAF5F4] border-[#9AC4C2] text-[#0B6362]'
                      : 'bg-[#FFFDF9] border-[#E6E0CE] text-[#525853]'
                  }`}
                >
                  MBank (Rekening)
                </button>
              </div>
            </div>
          )}

          {/* Info Tarik Tunai */}
          {type === 'withdrawal' && (
            <div className="rounded-xl bg-[#F6F3E7] border border-[#E6E0CE] px-3.5 py-2.5 text-xs text-[#525853]">
              Otomatis memotong saldo <strong className="text-[#1E2421]">MBank</strong> dan menambah saldo{' '}
              <strong className="text-[#1E2421]">Wallet (Cash)</strong>.
            </div>
          )}

          {/* Kategori Pengeluaran */}
          {type === 'expense' && (
            <div>
              <span className="block text-xs font-medium text-[#5A6562] mb-1.5">Kategori</span>
              <div className="grid grid-cols-2 gap-2">
                {USER_EXPENSE_CATEGORIES.map((cat) => {
                  const active = category === cat.code;
                  const token = getCategoryColor(cat.code);
                  return (
                    <button
                      key={cat.code}
                      type="button"
                      disabled={isLocked}
                      aria-pressed={active}
                      onClick={() => setCategory(cat.code)}
                      style={
                        active
                          ? { backgroundColor: token.solidBg, color: token.solidText }
                          : { backgroundColor: token.softBg, color: token.softText }
                      }
                      className="flex items-center gap-2 px-3 py-2.5 min-h-[44px] rounded-2xl text-left text-xs font-semibold transition-transform active:scale-95 disabled:opacity-60"
                    >
                      <CategoryIcon type="expense" category={cat.code} className="w-4 h-4 shrink-0" />
                      <span className="truncate">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tag Pemasukan */}
          {type === 'income' && (
            <div>
              <span className="block text-xs font-medium text-[#525853] mb-1.5">Tag Pemasukan</span>
              <div className="grid grid-cols-2 gap-2">
                {(['Gaji', 'Lainnya'] as IncomeTag[]).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    disabled={isLocked}
                    onClick={() => setIncomeTag(tag)}
                    className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                      incomeTag === tag
                        ? 'bg-[#EAF5F4] border-[#0E7C7B] text-[#0B6362]'
                        : 'bg-[#FFFDF9] border-[#E6E0CE] text-[#525853]'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Tombol Aksi */}
          <div className="pt-2 flex items-center gap-2.5">
            {editingTx && (
              <button
                type="button"
                disabled={isLocked}
                onClick={() => {
                  onDelete(editingTx.id);
                  onClose();
                }}
                className="min-h-[48px] px-4 rounded-xl border border-[#EBC3BC] bg-[#FCEFEB] text-[#A83D32] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                aria-label="Hapus transaksi"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Hapus</span>
              </button>
            )}
            <button
              type="submit"
              disabled={isLocked}
              className="flex-1 min-h-[48px] rounded-xl text-sm font-semibold btn-matcha-tactile disabled:opacity-50"
            >
              Simpan Transaksi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
