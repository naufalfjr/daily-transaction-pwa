import { useEffect, useState } from 'react';
import { Plus, Sparkles, Trash2, X } from 'lucide-react';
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
} from '../types/finance';
import { formatIDR } from '../utils/ledger';
import {
  buildPresetsFromFrequent,
  generatePresetId,
  type TransactionPreset,
} from '../utils/presets';
import { CategoryIcon } from './CategoryIcon';

interface PresetManagerSheetProps {
  presets: TransactionPreset[];
  transactions: Transaction[];
  onChangePresets: (next: TransactionPreset[]) => void;
  onClose: () => void;
}

export function PresetManagerSheet({
  presets,
  transactions,
  onChangePresets,
  onClose,
}: PresetManagerSheetProps) {
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [title, setTitle] = useState<string>('');
  const [amountDraft, setAmountDraft] = useState<string>('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [account, setAccount] = useState<AccountType>('wallet');
  const [category, setCategory] = useState<ExpenseCategoryCode>('Kns');
  const [incomeTag, setIncomeTag] = useState<IncomeTag>('Lainnya');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  const handleResetForm = () => {
    setTitle('');
    setAmountDraft('');
    setType('expense');
    setAccount('wallet');
    setCategory('Kns');
    setIncomeTag('Lainnya');
    setErrorMsg('');
  };

  const handleAddPreset = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('Nama / keterangan wajib diisi.');
      return;
    }
    const digits = amountDraft.replace(/\D/g, '');
    const parsedAmount = digits ? Number(digits) : undefined;
    const validAmount =
      parsedAmount !== undefined && Number.isFinite(parsedAmount) && parsedAmount > 0
        ? Math.round(parsedAmount)
        : undefined;

    const nextPreset: TransactionPreset = {
      id: generatePresetId(),
      title: cleanTitle,
      ...(validAmount !== undefined ? { amount: validAmount } : {}),
      type,
      account,
      ...(type === 'expense' ? { category } : { incomeTag }),
    };

    onChangePresets([...presets, nextPreset]);
    handleResetForm();
    setFormOpen(false);
  };

  const handleDeletePreset = (id: string) => {
    onChangePresets(presets.filter((p) => p.id !== id));
  };

  const handlePopulateFrequent = () => {
    const generated = buildPresetsFromFrequent(transactions, 5);
    if (generated.length > 0) {
      onChangePresets(generated);
    }
  };

  const hasFrequentCandidates = transactions.some(
    (tx) => (tx.type === 'expense' || tx.type === 'income') && tx.category !== 'Slh'
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#142323]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preset-sheet-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] max-h-[90dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-4 pt-2.5 pb-2.5 border-b border-[rgba(17,24,39,0.06)]">
          <div
            aria-hidden="true"
            className="w-9 h-1 rounded-full bg-[#D1DBD8] mx-auto mb-2 sm:hidden"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 id="preset-sheet-title" className="text-[15px] font-bold text-[#142323] truncate">
                Kelola Preset Transaksi
              </h2>
              <p className="text-[11px] text-[#4B5D5C] tabular-nums">
                {presets.length} preset tersimpan
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#4B5D5C] hover:bg-[#F4F7F6] shrink-0"
              aria-label="Tutup kelola preset"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="px-4 pt-3 pb-2 space-y-3">
          {/* Daftar preset grouped list */}
          {presets.length === 0 ? (
            <div className="rounded-[20px] bg-[#F4F7F6] p-5 text-center space-y-2.5">
              <p className="text-[13px] font-semibold text-[#142323]">
                Belum ada preset transaksi
              </p>
              <p className="text-[11px] text-[#4B5D5C] leading-snug">
                Tambahkan template transaksi rutin agar pencatatan cukup 1 tap di sheet Catat Transaksi.
              </p>
              {hasFrequentCandidates && (
                <button
                  type="button"
                  onClick={handlePopulateFrequent}
                  className="mt-1 inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-[#ECFDF3] text-[#005C47] text-xs font-semibold hover:bg-[#D5F5E3] active:scale-[0.98] transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ambil dari Transaksi Sering</span>
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-[20px] bg-white border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden divide-y divide-[rgba(17,24,39,0.06)]">
              {presets.map((preset) => {
                const isExpense = preset.type === 'expense';
                const catMeta = isExpense ? getCategoryMeta(preset.category) : null;
                const catColor = isExpense ? getCategoryColor(preset.category) : null;
                const accountLabel = preset.account === 'mbank' ? 'MBank' : 'Wallet';
                const subLabel = isExpense
                  ? `${catMeta?.shortLabel ?? 'Konsumsi'} · ${accountLabel}`
                  : `${preset.incomeTag ?? 'Lainnya'} · ${accountLabel}`;

                return (
                  <div
                    key={preset.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        style={
                          catColor
                            ? { backgroundColor: catColor.softBg, color: catColor.softText }
                            : undefined
                        }
                        className={`w-8 h-8 rounded-lg shrink-0 inline-flex items-center justify-center ${
                          catColor ? '' : 'bg-[#ECFDF3] text-[#005C47]'
                        }`}
                      >
                        <CategoryIcon
                          type={preset.type}
                          category={preset.category}
                          className="w-4 h-4"
                        />
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-[13px] font-semibold text-[#142323] leading-tight truncate">
                          {preset.title}
                        </p>
                        <p className="text-[11px] text-[#4B5D5C] leading-tight truncate">
                          {subLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          preset.amount
                            ? isExpense
                              ? 'text-[#142323]'
                              : 'text-[#005C47]'
                            : 'text-[#8DA09C] font-medium'
                        }`}
                      >
                        {preset.amount ? formatIDR(preset.amount) : 'Fleksibel'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeletePreset(preset.id)}
                        className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#A63B30] hover:bg-[#FCEFEB] transition-colors"
                        aria-label={`Hapus preset ${preset.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Tombol / Form + Tambah Preset */}
          {!formOpen ? (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="w-full h-10 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Preset</span>
            </button>
          ) : (
            <form
              onSubmit={handleAddPreset}
              className="rounded-[20px] bg-[#F4F7F6] border border-[rgba(17,24,39,0.06)] p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-bold text-[#142323]">Preset Baru</span>
                <button
                  type="button"
                  onClick={() => {
                    handleResetForm();
                    setFormOpen(false);
                  }}
                  className="text-[11px] font-semibold text-[#4B5D5C] hover:text-[#142323]"
                >
                  Batal
                </button>
              </div>

              {/* Arah Keluar / Masuk */}
              <div className="grid grid-cols-2 gap-0.5 bg-white p-0.5 rounded-full h-9 border border-[rgba(17,24,39,0.06)]">
                <button
                  type="button"
                  onClick={() => setType('expense')}
                  className={`rounded-full text-[11px] font-semibold transition-colors ${
                    type === 'expense' ? 'bg-[#005C47] text-white' : 'text-[#4B5D5C]'
                  }`}
                >
                  Keluar
                </button>
                <button
                  type="button"
                  onClick={() => setType('income')}
                  className={`rounded-full text-[11px] font-semibold transition-colors ${
                    type === 'income' ? 'bg-[#005C47] text-white' : 'text-[#4B5D5C]'
                  }`}
                >
                  Masuk
                </button>
              </div>

              {/* Nama */}
              <div>
                <label
                  htmlFor="preset-title"
                  className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1"
                >
                  Nama / Keterangan
                </label>
                <input
                  id="preset-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="Contoh: Kopi susu"
                  className="w-full px-3.5 h-10 rounded-full border border-[#005C47]/15 bg-white text-[16px] text-[#142323] focus:border-[#005C47]/45 focus:ring-2 focus:ring-[#005C47]/15 focus:outline-none"
                />
                {errorMsg && (
                  <p className="mt-1 px-1 text-[11px] font-medium text-[#A63B30]">{errorMsg}</p>
                )}
              </div>

              {/* Nominal Opsional & Akun */}
              <div className="grid grid-cols-2 gap-2 items-end">
                <div>
                  <label
                    htmlFor="preset-amount"
                    className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1"
                  >
                    Nominal (opsional)
                  </label>
                  <div className="h-10 px-3 rounded-full border border-[#005C47]/15 bg-white flex items-center gap-1 focus-within:border-[#005C47]/45 focus-within:ring-2 focus-within:ring-[#005C47]/15">
                    <span className="text-[11px] font-semibold text-[#6B7E7B] shrink-0">Rp</span>
                    <input
                      id="preset-amount"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={amountDraft}
                      onChange={(e) => setAmountDraft(e.target.value.replace(/\D/g, ''))}
                      placeholder="Kosong"
                      className="w-full min-w-0 bg-transparent text-[16px] font-semibold text-[#142323] tabular-nums placeholder:text-[#9AA8A5] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <span className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
                    Akun
                  </span>
                  <div className="grid grid-cols-2 gap-0.5 bg-white p-0.5 rounded-full h-10 border border-[rgba(17,24,39,0.06)]">
                    <button
                      type="button"
                      onClick={() => setAccount('wallet')}
                      className={`rounded-full text-[11px] font-semibold transition-colors ${
                        account === 'wallet' ? 'bg-[#005C47] text-white' : 'text-[#4B5D5C]'
                      }`}
                    >
                      Wallet
                    </button>
                    <button
                      type="button"
                      onClick={() => setAccount('mbank')}
                      className={`rounded-full text-[11px] font-semibold transition-colors ${
                        account === 'mbank' ? 'bg-[#005C47] text-white' : 'text-[#4B5D5C]'
                      }`}
                    >
                      MBank
                    </button>
                  </div>
                </div>
              </div>

              {/* Kategori / Tag */}
              {type === 'expense' ? (
                <div>
                  <span className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
                    Kategori
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {USER_EXPENSE_CATEGORIES.map((cat) => {
                      const active = category === cat.code;
                      const token = getCategoryColor(cat.code);
                      return (
                        <button
                          key={cat.code}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setCategory(cat.code)}
                          style={
                            active
                              ? { backgroundColor: token.solidBg, color: token.solidText }
                              : { backgroundColor: token.softBg, color: token.softText }
                          }
                          className="flex items-center gap-2 px-3 h-9 rounded-full text-left text-[11px] font-semibold transition-transform active:scale-95"
                        >
                          <CategoryIcon
                            type="expense"
                            category={cat.code}
                            className="w-3.5 h-3.5 shrink-0"
                          />
                          <span className="truncate">{cat.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div>
                  <span className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
                    Tag Pemasukan
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['Gaji', 'Lainnya'] as IncomeTag[]).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setIncomeTag(tag)}
                        className={`h-9 rounded-full text-xs font-semibold transition-colors ${
                          incomeTag === tag
                            ? 'bg-[#005C47] text-white'
                            : 'bg-white text-[#4B5D5C] border border-[rgba(17,24,39,0.06)]'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                className="w-full h-10 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-xs font-semibold active:scale-[0.98] transition-colors"
              >
                Simpan Preset
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
