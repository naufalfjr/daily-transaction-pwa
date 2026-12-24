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
import { CompactDatePicker } from './CompactDatePicker';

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
    // Kelola sebagai draft string agar keyboard numerik iOS bebas bug leading zero
    const digitsOnly = raw.replace(/\D/g, '');
    setAmountDraft(digitsOnly);
    if (errorMsg) setErrorMsg('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-4 pt-3 pb-2.5 border-b border-[#DCE5E3] flex items-center justify-between">
          <h2 id="sheet-title" className="text-[15px] font-bold text-[#142323]">
            {editingTx ? 'Edit Transaksi' : 'Catat Transaksi'}
          </h2>
          <div className="flex items-center gap-1.5">
            {editingTx && (
              <button
                type="button"
                onClick={() => setIsLocked((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-xl text-[11px] font-semibold ${
                  isLocked
                    ? 'bg-[#DDF1EB] text-[#005C47]'
                    : 'bg-[#F1F6F5] text-[#4B5D5C]'
                }`}
                aria-label={isLocked ? 'Buka kunci transaksi' : 'Kunci transaksi'}
              >
                {isLocked ? (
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
          {isLocked && (
            <div className="rounded-xl bg-[#FCEFEB] px-3 py-2 text-[11px] font-medium text-[#A63B30]">
              Transaksi ini terkunci. Buka kunci di kanan atas untuk mengubah atau menghapus.
            </div>
          )}

          {/* Pemilih Tipe Transaksi */}
          {type !== 'adjustment' ? (
            <div className="grid grid-cols-3 gap-1 bg-[#F1F6F5] p-1 rounded-xl">
              {typeOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={isLocked}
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
                  disabled={isLocked}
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
                disabled={isLocked}
                onChange={setDate}
              />
            </div>

            {(type === 'expense' || type === 'income') && (
              <div>
                <span className="block text-[11px] font-semibold text-[#4B5D5C] mb-1">Akun</span>
                <div className="grid grid-cols-2 gap-1 bg-[#F1F6F5] p-0.5 rounded-xl min-h-[40px]">
                  <button
                    type="button"
                    disabled={isLocked}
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
                    disabled={isLocked}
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
                <span>MBank ke Wallet</span>
              </div>
            )}
          </div>

          {/* Kategori Pengeluaran (Grid Ringkas 2 Kolom dengan Token Warna Terpusat) */}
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
                      disabled={isLocked}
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
              <span className="block text-[11px] font-semibold text-[#4B5D5C] mb-1">Tag Pemasukan</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['Gaji', 'Lainnya'] as IncomeTag[]).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    disabled={isLocked}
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
                disabled={isLocked}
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
              disabled={isLocked}
              className="flex-1 min-h-[44px] rounded-2xl text-sm font-semibold btn-matcha-tactile disabled:opacity-50"
            >
              Simpan Transaksi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
