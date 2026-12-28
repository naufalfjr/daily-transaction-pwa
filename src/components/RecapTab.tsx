import { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import { EXPENSE_CATEGORIES, getCategoryColor } from '../constants/categories';
import type { AccountBalance, AccountType, InitialBalance, LedgerState } from '../types/finance';
import {
  buildBackupJSONFilename,
  buildMonthlyCSV,
  parseBackupJSON,
  serializeBackupJSON,
  shareOrDownloadFile,
} from '../utils/exportImport';
import {
  computeMonthlyLedger,
  formatIDR,
  formatMonthLabel,
  shiftMonthKey,
} from '../utils/ledger';
import { CategoryIcon } from './CategoryIcon';

interface RecapTabProps {
  state: LedgerState;
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  onUpdateInitialBalance: (balance: InitialBalance) => void;
  onSetMonthlyCheckpoint: (monthKey: string, account: AccountType, amount: number | null) => void;
  onImportState: (nextState: LedgerState) => void;
}

interface MonthlyCheckpointCardProps {
  monthKey: string;
  autoOpening: AccountBalance;
  currentOpening: AccountBalance;
  hasCheckpoint: { wallet: boolean; mbank: boolean };
  onSaveCheckpoint: (monthKey: string, account: AccountType, amount: number | null) => void;
  onNotify: (msg: { type: 'success' | 'error'; text: string }) => void;
}

function MonthlyCheckpointCard({
  monthKey,
  autoOpening,
  currentOpening,
  hasCheckpoint,
  onSaveCheckpoint,
  onNotify,
}: MonthlyCheckpointCardProps) {
  const [cpMbankDraft, setCpMbankDraft] = useState<string>(String(currentOpening.mbank));
  const [cpWalletDraft, setCpWalletDraft] = useState<string>(String(currentOpening.wallet));

  const handleApply = (account: AccountType, draft: string) => {
    const label = account === 'mbank' ? 'MBank' : 'Wallet';
    const num = Number(draft.replace(/\D/g, '')) || 0;
    onSaveCheckpoint(monthKey, account, num);
    onNotify({
      type: 'success',
      text: `Checkpoint saldo awal ${label} bulan ${formatMonthLabel(monthKey)} disimpan.`,
    });
  };

  const handleReset = (account: AccountType) => {
    const label = account === 'mbank' ? 'MBank' : 'Wallet';
    onSaveCheckpoint(monthKey, account, null);
    if (account === 'mbank') setCpMbankDraft(String(autoOpening.mbank));
    else setCpWalletDraft(String(autoOpening.wallet));
    onNotify({
      type: 'success',
      text: `Checkpoint ${label} bulan ${formatMonthLabel(monthKey)} dihapus; kembali ke perhitungan otomatis.`,
    });
  };

  return (
    <section className="bg-[var(--surface-card)] rounded-3xl p-4 space-y-3">
      <div>
        <h2 className="text-sm font-bold text-[var(--ink-primary)]">
          Sesuaikan / Checkpoint Saldo Bulan Ini
        </h2>
        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
          Opsional untuk menyamakan saldo awal {formatMonthLabel(monthKey)} dengan rekening atau dompet aktual tanpa menghapus riwayat bulan sebelumnya. Bulan berikutnya otomatis lanjut dari saldo akhir hasil checkpoint.
        </p>
      </div>

      {/* MBank Checkpoint */}
      <div className="rounded-2xl bg-[#005C47]/8 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#005C47]">MBank (Rekening)</span>
          {hasCheckpoint.mbank ? (
            <span className="px-2 py-0.5 rounded-full bg-[#005C47] text-[10px] font-semibold text-white">
              Checkpoint
            </span>
          ) : (
            <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
              Otomatis: {formatIDR(autoOpening.mbank)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <input
            aria-label="Checkpoint saldo awal MBank"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={cpMbankDraft}
            onChange={(e) => setCpMbankDraft(e.target.value.replace(/\D/g, ''))}
            className="flex-1 min-w-0 px-3 py-2 min-h-[40px] rounded-xl bg-white text-[16px] font-semibold text-[var(--ink-primary)] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#005C47]/35"
          />
          <button
            type="button"
            onClick={() => handleApply('mbank', cpMbankDraft)}
            className="px-3.5 min-h-[40px] rounded-xl bg-[#005C47] text-white text-xs font-semibold hover:brightness-95 active:scale-95 transition-transform shrink-0"
          >
            Simpan
          </button>
          {hasCheckpoint.mbank && (
            <button
              type="button"
              onClick={() => handleReset('mbank')}
              className="w-10 h-10 rounded-xl bg-white text-[var(--ink-muted)] inline-flex items-center justify-center hover:text-[var(--ink-primary)] shrink-0"
              aria-label="Hapus checkpoint MBank bulan ini"
              title="Kembalikan ke otomatis"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Wallet Checkpoint */}
      <div className="rounded-2xl bg-[#E0F354]/30 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#142219]">Wallet (Cash)</span>
          {hasCheckpoint.wallet ? (
            <span className="px-2 py-0.5 rounded-full bg-[#E0F354] text-[10px] font-semibold text-[#142219]">
              Checkpoint
            </span>
          ) : (
            <span className="text-[11px] text-[#354434] tabular-nums">
              Otomatis: {formatIDR(autoOpening.wallet)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <input
            aria-label="Checkpoint saldo awal Wallet"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={cpWalletDraft}
            onChange={(e) => setCpWalletDraft(e.target.value.replace(/\D/g, ''))}
            className="flex-1 min-w-0 px-3 py-2 min-h-[40px] rounded-xl bg-white text-[16px] font-semibold text-[var(--ink-primary)] tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/35"
          />
          <button
            type="button"
            onClick={() => handleApply('wallet', cpWalletDraft)}
            className="px-3.5 min-h-[40px] rounded-xl bg-[#008C8D] text-white text-xs font-semibold hover:brightness-95 active:scale-95 transition-transform shrink-0"
          >
            Simpan
          </button>
          {hasCheckpoint.wallet && (
            <button
              type="button"
              onClick={() => handleReset('wallet')}
              className="w-10 h-10 rounded-xl bg-white text-[#142219] inline-flex items-center justify-center hover:brightness-95 shrink-0"
              aria-label="Hapus checkpoint Wallet bulan ini"
              title="Kembalikan ke otomatis"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

export default function RecapTab({
  state,
  selectedMonth,
  onChangeMonth,
  onUpdateInitialBalance,
  onSetMonthlyCheckpoint,
  onImportState,
}: RecapTabProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [walletDraft, setWalletDraft] = useState<string>(String(state.initialBalance.wallet));
  const [mbankDraft, setMbankDraft] = useState<string>(String(state.initialBalance.mbank));
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const ledger = useMemo(
    () => computeMonthlyLedger(state, selectedMonth),
    [state, selectedMonth]
  );

  const { categoryBreakdown, adjustmentItems, adjustmentNet } = useMemo(() => {
    const totals = new Map<string, number>();
    const adjustments = ledger.monthTransactions.filter(
      (tx) => tx.type === 'adjustment' || tx.category === 'Slh'
    );
    let maxVal = 0;

    for (const tx of ledger.monthTransactions) {
      if (tx.type === 'expense' && tx.category !== 'Slh') {
        const code = tx.category ?? 'Kns';
        const next = (totals.get(code) ?? 0) + Math.abs(tx.amount);
        totals.set(code, next);
        if (next > maxVal) maxVal = next;
      }
    }

    const breakdown = EXPENSE_CATEGORIES.filter((cat) => !cat.isSystem).map((cat) => {
      const amount = totals.get(cat.code) ?? 0;
      const ratio = maxVal > 0 && amount > 0 ? Math.min(100, Math.round((amount / maxVal) * 100)) : 0;
      return { ...cat, amount, ratio };
    });

    const netAdj = adjustments.reduce((sum, tx) => sum + tx.amount, 0);

    return {
      categoryBreakdown: breakdown,
      adjustmentItems: adjustments,
      adjustmentNet: netAdj,
    };
  }, [ledger.monthTransactions]);

  const handleSaveInitial = (e: React.FormEvent) => {
    e.preventDefault();
    const wallet = Number(walletDraft.replace(/\D/g, '')) || 0;
    const mbank = Number(mbankDraft.replace(/\D/g, '')) || 0;
    onUpdateInitialBalance({ wallet, mbank });
    setStatusMessage({ type: 'success', text: 'Saldo awal ledger berhasil diperbarui.' });
  };

  const handleExportCSV = async () => {
    const csv = buildMonthlyCSV(
      selectedMonth,
      ledger.monthTransactions,
      ledger.openingBalance,
      ledger.closingBalance
    );
    const result = await shareOrDownloadFile(
      csv,
      `kas-harian-${selectedMonth}.csv`,
      'text/csv;charset=utf-8'
    );
    if (result === 'shared') {
      setStatusMessage({ type: 'success', text: 'CSV dibagikan melalui Share Sheet.' });
    } else if (result === 'downloaded') {
      setStatusMessage({ type: 'success', text: 'CSV berhasil diunduh.' });
    }
  };

  const handleExportJSON = async () => {
    const now = new Date();
    const json = serializeBackupJSON(state, now);
    const result = await shareOrDownloadFile(
      json,
      buildBackupJSONFilename(now),
      'application/json'
    );
    if (result === 'shared') {
      setStatusMessage({ type: 'success', text: 'Backup JSON dibagikan melalui Share Sheet.' });
    } else if (result === 'downloaded') {
      setStatusMessage({ type: 'success', text: 'Backup JSON berhasil diunduh.' });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseBackupJSON(text);
      onImportState(parsed);
      setWalletDraft(String(parsed.initialBalance.wallet));
      setMbankDraft(String(parsed.initialBalance.mbank));
      setStatusMessage({
        type: 'success',
        text: `Berhasil mengimpor ${parsed.transactions.length} transaksi.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file backup.',
      });
    }
  };

  const netFlow = ledger.totalIncome - ledger.totalExpense + ledger.totalAdjustment;

  return (
    <div className="space-y-4 pb-6">
      {/* Header Bulan */}
      <header className="flex items-center justify-between pt-1">
        <h1 className="text-lg font-bold text-[var(--ink-primary)]">Rekap & Cadangan</h1>
        <div className="flex items-center gap-0.5 bg-[var(--surface-card)] rounded-2xl p-1">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, -1))}
            className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-[var(--ink-primary)] hover:bg-[var(--bg-app)]"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="px-2 text-xs font-semibold text-[var(--ink-primary)] min-w-[100px] text-center whitespace-nowrap">
            {formatMonthLabel(selectedMonth)}
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, 1))}
            className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-[var(--ink-primary)] hover:bg-[var(--bg-app)]"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {statusMessage && (
        <div
          role="status"
          className={`rounded-2xl px-3.5 py-2.5 text-xs font-semibold ${
            statusMessage.type === 'success'
              ? 'bg-[#DDF1EB] text-[#005C47]'
              : 'bg-[#FCEFEB] text-[#A63B30]'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Ringkasan Arus Kas Bulan Ini (2 kolom + 1 baris penuh + bar perbandingan horizontal) */}
      <section aria-label="Ringkasan arus kas" className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-[var(--surface-card)] rounded-2xl p-3.5 min-w-0">
            <p className="text-[11px] font-medium text-[var(--ink-muted)]">Pemasukan</p>
            <p className="mt-1 text-base font-bold text-[#005C47] tabular-nums break-words">
              {formatIDR(ledger.totalIncome)}
            </p>
          </div>
          <div className="bg-[var(--surface-card)] rounded-2xl p-3.5 min-w-0">
            <p className="text-[11px] font-medium text-[var(--ink-muted)]">Pengeluaran</p>
            <p className="mt-1 text-base font-bold text-[#C45246] tabular-nums break-words">
              {formatIDR(ledger.totalExpense)}
            </p>
          </div>
        </div>

        <div className="bg-[var(--surface-card)] rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--ink-muted)]">Arus Bersih</p>
            <p
              className={`text-base font-bold tabular-nums ${
                netFlow >= 0 ? 'text-[#005C47]' : 'text-[#C45246]'
              }`}
            >
              {netFlow > 0 ? `+${formatIDR(netFlow)}` : formatIDR(netFlow)}
            </p>
          </div>

          {/* Bar Perbandingan Horizontal Pemasukan vs Pengeluaran */}
          {(() => {
            const totalFlow = ledger.totalIncome + ledger.totalExpense;
            const incomePct = totalFlow > 0 ? Math.round((ledger.totalIncome / totalFlow) * 100) : 0;
            const expensePct = totalFlow > 0 ? 100 - incomePct : 0;
            return (
              <div className="space-y-1">
                <div
                  className="h-2.5 w-full rounded-full bg-[#ECE6D6] overflow-hidden flex gap-0.5"
                  role="img"
                  aria-label={`Perbandingan Pemasukan ${incomePct}% dan Pengeluaran ${expensePct}%`}
                >
                  {totalFlow > 0 && (
                    <>
                      {ledger.totalIncome > 0 && (
                        <div
                          className="h-full bg-[#005C47]"
                          style={{ width: `${Math.max(incomePct, 2)}%` }}
                        />
                      )}
                      {ledger.totalExpense > 0 && (
                        <div
                          className="h-full bg-[#C45246]"
                          style={{ width: `${Math.max(expensePct, 2)}%` }}
                        />
                      )}
                    </>
                  )}
                </div>
                <div className="flex items-center justify-between text-[10px] font-semibold tabular-nums text-[var(--ink-muted)]">
                  <span>Masuk {incomePct}%</span>
                  <span>Keluar {expensePct}%</span>
                </div>
              </div>
            );
          })()}
        </div>
      </section>

      {/* Baris Ringkas Koreksi Saldo (Slh) - di luar Total keluar */}
      {adjustmentItems.length > 0 && (
        <section
          aria-label="Ringkasan koreksi saldo"
          className="bg-[#EAE7DF] rounded-2xl px-4 py-3 flex items-center justify-between gap-2 text-xs text-[#2E2D2A]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-1.5 py-0.5 rounded bg-[#5A5852] text-[10px] font-semibold text-white shrink-0">
              Koreksi
            </span>
            <span className="font-medium truncate">
              Koreksi saldo ({adjustmentItems.length} item, di luar Total keluar)
            </span>
          </div>
          <span className="font-semibold tabular-nums shrink-0">
            {adjustmentNet > 0 ? `+${formatIDR(adjustmentNet)}` : formatIDR(adjustmentNet)}
          </span>
        </section>
      )}

      {/* Rincian Kategori */}
      <section className="bg-[var(--surface-card)] rounded-3xl p-4 space-y-3">
        <h2 className="text-sm font-bold text-[var(--ink-primary)]">Pengeluaran per Kategori</h2>
        <div className="space-y-2.5">
          {categoryBreakdown.map((item) => {
            const token = getCategoryColor(item.code);
            return (
              <div key={item.code} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="inline-flex items-center gap-2 font-medium text-[var(--ink-primary)] min-w-0">
                    <span
                      style={{ backgroundColor: token.softBg, color: token.softText }}
                      className="w-6 h-6 rounded-lg inline-flex items-center justify-center shrink-0"
                    >
                      <CategoryIcon type="expense" category={item.code} className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">{item.shortLabel}</span>
                  </span>
                  <span className="font-semibold text-[var(--ink-primary)] tabular-nums shrink-0">
                    {formatIDR(item.amount)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#ECE6D6] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${item.ratio}%`, backgroundColor: token.barColor }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Checkpoint Saldo Awal Bulan Ini (Opsional) */}
      <MonthlyCheckpointCard
        key={selectedMonth}
        monthKey={selectedMonth}
        autoOpening={ledger.autoOpeningBalance}
        currentOpening={ledger.openingBalance}
        hasCheckpoint={ledger.hasCheckpoint}
        onSaveCheckpoint={onSetMonthlyCheckpoint}
        onNotify={setStatusMessage}
      />

      {/* Saldo Awal Basis (Continuous Ledger) */}
      <section className="bg-[var(--surface-card)] rounded-3xl p-4">
        <h2 className="text-sm font-bold text-[var(--ink-primary)]">
          Saldo Awal Basis (Continuous Ledger)
        </h2>
        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
          Angka ini adalah titik awal perhitungan otomatis bulan ke bulan (bukan saldo bulan yang sedang dibuka).
        </p>

        <form onSubmit={handleSaveInitial} className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="init-wallet" className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1">
                Wallet Awal (Rp)
              </label>
              <input
                id="init-wallet"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={walletDraft}
                onChange={(e) => setWalletDraft(e.target.value.replace(/\D/g, ''))}
                className="w-full px-3 py-2 min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[#F6FAF9] text-[16px] font-semibold text-[var(--ink-primary)] tabular-nums focus:bg-white focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="init-mbank" className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1">
                MBank Awal (Rp)
              </label>
              <input
                id="init-mbank"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={mbankDraft}
                onChange={(e) => setMbankDraft(e.target.value.replace(/\D/g, ''))}
                className="w-full px-3 py-2 min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[#F6FAF9] text-[16px] font-semibold text-[var(--ink-primary)] tabular-nums focus:bg-white focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-2xl bg-[var(--bg-app)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center justify-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Simpan Saldo Awal</span>
          </button>
        </form>
      </section>

      {/* Export & Backup (iOS Friendly) */}
      <section className="bg-[var(--surface-card)] rounded-3xl p-4 space-y-2.5">
        <h2 className="text-sm font-bold text-[var(--ink-primary)]">Ekspor & Cadangan Data</h2>
        <p className="text-xs text-[var(--ink-muted)]">
          Mendukung iOS Share Sheet (Simpan ke File) dan unduhan langsung.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleExportCSV}
            className="min-h-[44px] px-3.5 rounded-2xl bg-[#F1F6F5] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center justify-center gap-2"
          >
            <FileSpreadsheet className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <span>Export CSV ({selectedMonth})</span>
          </button>

          <button
            type="button"
            onClick={handleExportJSON}
            className="min-h-[44px] px-3.5 rounded-2xl bg-[#F1F6F5] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <span>Backup JSON</span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportFile}
          className="hidden"
          aria-label="Pilih file backup JSON"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full min-h-[44px] px-3.5 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-white text-xs font-semibold text-[var(--ink-muted)] inline-flex items-center justify-center gap-2"
        >
          <Upload className="w-4 h-4" aria-hidden="true" />
          <span>Pulihkan dari Backup JSON</span>
        </button>
      </section>
    </div>
  );
}
