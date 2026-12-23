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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E2421]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cek-act-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative w-full max-w-md bg-[#FFFDF9] rounded-t-3xl sm:rounded-2xl border border-[#E6E0CE] shadow-xl p-5 pb-safe-sheet">
        <div className="flex items-center justify-between pb-3 border-b border-[#ECE6D6]">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#0B6362]" aria-hidden="true" />
            <h2 id="cek-act-title" className="text-base font-semibold text-[#1E2421]">
              Cek Cash Aktual (Cek Act)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-[#525853] hover:bg-[#F6F3E7]"
            aria-label="Tutup modal Cek Act"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="mt-4 space-y-4">
          <div className="rounded-xl bg-[#FBF1E3] border border-[#EBD4B4] px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-xs font-medium text-[#8A4A12]">Saldo Wallet Sistem</span>
            <span className="text-sm font-semibold text-[#1E2421] tabular-nums">
              {formatIDR(systemWalletBalance)}
            </span>
          </div>

          <div>
            <label htmlFor="actual-cash" className="block text-xs font-medium text-[#525853] mb-1.5">
              Nominal Cash Fisik Aktual (Rp)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#525853]">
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
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#E6E0CE] bg-[#FCF9F2] text-lg font-semibold text-[#1E2421] tabular-nums focus:bg-[#FFFDF9] focus:border-[#0E7C7B] focus:outline-none"
              />
            </div>
          </div>

          {hasInput && (
            <div className="rounded-xl bg-[#F6F3E7] border border-[#E6E0CE] p-3.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#525853]">Selisih (Aktual - Sistem)</span>
                <span
                  className={`text-sm font-semibold tabular-nums ${
                    diff === 0
                      ? 'text-[#0B6362]'
                      : diff > 0
                        ? 'text-[#0B6362]'
                        : 'text-[#A83D32]'
                  }`}
                >
                  {diff > 0 ? `+${formatIDR(diff)}` : formatIDR(diff)}
                </span>
              </div>
              <p className="text-[11px] text-[#525853]">
                {diff === 0
                  ? 'Cash fisik sudah cocok dengan catatan sistem.'
                  : `Akan dibuat 1 transaksi penyesuaian (Selisih Kas / Slh) bertanggal ${formatDateHeader(adjustmentDate)} agar saldo Wallet cocok.`}
              </p>
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 rounded-xl border border-[#E6E0CE] bg-[#FFFDF9] text-xs font-semibold text-[#525853]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!hasInput}
              className="flex-1 min-h-[48px] rounded-xl text-sm font-semibold btn-matcha-tactile disabled:opacity-50"
            >
              {diff === 0 ? 'Sudah Cocok' : 'Buat Transaksi Selisih'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
