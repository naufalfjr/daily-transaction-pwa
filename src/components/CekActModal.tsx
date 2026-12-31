import { useEffect, useState } from 'react';
import { Scale, X } from 'lucide-react';
import { formatDateHeader, formatIDR, getCurrentMonthKey, getTodayISO } from '../utils/ledger';

function getEndOfMonthISO(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const lastDay = new Date(year, month, 0).getDate();
  return `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
}

interface CekActModalProps {
  selectedMonth: string;
  systemWalletBalance: number;
  onClose: () => void;
  onCreateAdjustment: (diff: number, date: string) => void;
}

export function CekActModal({
  selectedMonth,
  systemWalletBalance,
  onClose,
  onCreateAdjustment,
}: CekActModalProps) {
  const [actualDraft, setActualDraft] = useState<string>('');
  const adjustmentDate =
    selectedMonth === getCurrentMonthKey() ? getTodayISO() : getEndOfMonthISO(selectedMonth);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const hasInput = actualDraft.length > 0;
  const actualAmount = Number(actualDraft.replace(/\D/g, '')) || 0;
  const diff = actualAmount - systemWalletBalance;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasInput || diff === 0) {
      onClose();
      return;
    }
    onCreateAdjustment(diff, adjustmentDate);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#142323]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cek-act-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative w-full max-w-md bg-white rounded-t-[28px] sm:rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] px-4 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
        <div
          aria-hidden="true"
          className="w-9 h-1 rounded-full bg-[#D1DBD8] mx-auto mb-2.5 sm:hidden"
        />

        <div className="flex items-center justify-between pb-3 border-b border-[rgba(17,24,39,0.06)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#ECFDF3] text-[#005C47] inline-flex items-center justify-center shrink-0">
              <Scale className="w-4 h-4" aria-hidden="true" />
            </span>
            <h2 id="cek-act-title" className="text-[15px] font-bold text-[#142323] truncate">
              Cek Cash Aktual (Cek Act)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#4B5D5C] hover:bg-[#F4F7F6] shrink-0"
            aria-label="Tutup modal Cek Act"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="mt-3.5 space-y-3.5">
          <div className="rounded-2xl bg-[#F4F7F6] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#4B5D5C]">Saldo Wallet Sistem</span>
            <span className="text-sm font-bold text-[#142323] tabular-nums">
              {formatIDR(systemWalletBalance)}
            </span>
          </div>

          <div>
            <label htmlFor="actual-cash" className="block text-[11px] font-semibold text-[#4B5D5C] mb-1.5">
              Nominal Cash Fisik Aktual
            </label>
            <div className="h-11 px-4 rounded-full bg-[#F7FAF9] border border-[#005C47]/15 flex items-center gap-2 transition-colors focus-within:bg-white focus-within:border-[#005C47]/45 focus-within:ring-2 focus-within:ring-[#005C47]/15">
              <span
                aria-hidden="true"
                className="text-xs font-semibold text-[#6B7E7B] select-none shrink-0"
              >
                Rp
              </span>
              <input
                id="actual-cash"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={actualDraft}
                onChange={(e) => setActualDraft(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
                className="w-full min-w-0 bg-transparent text-[16px] font-bold text-[#142323] tabular-nums placeholder:text-[#9AA8A5] focus:outline-none"
              />
            </div>
          </div>

          {hasInput && (
            <div className="rounded-2xl bg-[#F4F7F6] border border-[rgba(17,24,39,0.06)] p-3.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#4B5D5C]">
                  Selisih (Aktual - Sistem)
                </span>
                <span
                  className={`text-sm font-bold tabular-nums ${
                    diff >= 0 ? 'text-[#005C47]' : 'text-[#A63B30]'
                  }`}
                >
                  {diff > 0 ? `+${formatIDR(diff)}` : formatIDR(diff)}
                </span>
              </div>
              <p className="text-[11px] text-[#4B5D5C] leading-snug">
                {diff === 0
                  ? 'Cash fisik sudah cocok dengan catatan sistem.'
                  : `Akan dibuat 1 transaksi penyesuaian (Selisih Kas / Slh) bertanggal ${formatDateHeader(adjustmentDate)} agar saldo Wallet cocok.`}
              </p>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-full bg-[#F4F7F6] text-xs font-semibold text-[#4B5D5C] hover:text-[#142323] transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!hasInput}
              className="flex-1 h-11 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-sm font-semibold active:scale-[0.98] transition-colors disabled:opacity-50"
            >
              {diff === 0 ? 'Sudah Cocok' : 'Buat Transaksi Selisih'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
