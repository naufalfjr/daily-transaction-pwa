import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  HardDrive,
  Landmark,
  Layers,
  RefreshCw,
  RotateCcw,
  Save,
  Upload,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { AccountBalance, AccountType, InitialBalance, LedgerState } from '../types/finance';
import {
  buildBackupJSONFilename,
  buildMonthlyCSV,
  parseBackupJSON,
  parseBackupMonthlyPlan,
  parseBackupPresets,
  parseBackupShoppingList,
  parseBackupSinkingFunds,
  serializeBackupJSON,
  shareOrDownloadFile,
} from '../utils/exportImport';
import type { MonthlyPlanState } from '../utils/monthlyPlan';
import type { TransactionPreset } from '../utils/presets';
import type { ShoppingItem } from '../utils/shoppingList';
import type { SinkingFund } from '../utils/sinkingFunds';
import {
  computeMonthlyLedger,
  formatIDR,
  formatMonthLabel,
  shiftMonthKey,
} from '../utils/ledger';

const HIDE_MBANK_KEY = 'kas_harian_hide_mbank_v1';

const GROUP_CARD_CLASS =
  'bg-white rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.06)] overflow-hidden divide-y divide-[rgba(17,24,39,0.06)]';

const SECTION_LABEL_CLASS =
  'px-4 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]';

function formatThousandsID(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

interface CurrencyFieldProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  onChange: (nextDigits: string) => void;
  align?: 'left' | 'right';
  className?: string;
}

function CurrencyField({
  id,
  ariaLabel,
  value,
  onChange,
  align = 'left',
  className = '',
}: CurrencyFieldProps) {
  const [isFocused, setIsFocused] = useState(false);
  const displayValue = isFocused ? value : formatThousandsID(value);

  return (
    <div
      className={`h-9 px-3.5 rounded-full bg-[#F7FAF9] border border-[#005C47]/15 flex items-center gap-1.5 transition-colors focus-within:bg-white focus-within:border-[#005C47]/45 focus-within:ring-2 focus-within:ring-[#005C47]/15 ${className}`}
    >
      <span
        aria-hidden="true"
        className="text-[12px] font-semibold text-[#6B7E7B] select-none shrink-0"
      >
        Rp
      </span>
      <input
        id={id}
        aria-label={ariaLabel}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={displayValue}
        placeholder="0"
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        className={`w-full min-w-0 bg-transparent text-[16px] font-semibold text-[#142323] tabular-nums placeholder:text-[#9AA8A5] focus:outline-none ${
          align === 'right' ? 'text-right' : 'text-left'
        }`}
      />
    </div>
  );
}

interface RecapTabProps {
  state: LedgerState;
  presets: TransactionPreset[];
  sinkingFunds: SinkingFund[];
  monthlyPlan: MonthlyPlanState;
  shoppingList: ShoppingItem[];
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  onUpdateInitialBalance: (balance: InitialBalance) => void;
  onSetMonthlyCheckpoint: (monthKey: string, account: AccountType, amount: number | null) => void;
  onImportState: (nextState: LedgerState) => void;
  onImportPresets: (nextPresets: TransactionPreset[]) => void;
  onImportSinkingFunds: (nextFunds: SinkingFund[]) => void;
  onImportMonthlyPlan: (nextPlan: MonthlyPlanState) => void;
  onImportShoppingList: (nextItems: ShoppingItem[]) => void;
  onOpenManagePresets: () => void;
}

interface MonthlyCheckpointCardProps {
  monthKey: string;
  autoOpening: AccountBalance;
  currentOpening: AccountBalance;
  hasCheckpoint: { wallet: boolean; mbank: boolean };
  onSaveCheckpoint: (monthKey: string, account: AccountType, amount: number | null) => void;
  onNotify: (msg: { type: 'success' | 'error'; text: string }) => void;
}

function MonthlyCheckpointGroup({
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
      text: `Checkpoint ${label} bulan ${formatMonthLabel(monthKey)} dihapus.`,
    });
  };

  return (
    <section aria-labelledby="sys-checkpoint-heading">
      <div className="flex items-baseline justify-between gap-2 px-3.5 pb-1">
        <h2
          id="sys-checkpoint-heading"
          className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]"
        >
          Checkpoint · {formatMonthLabel(monthKey)}
        </h2>
      </div>

      <div className={GROUP_CARD_CLASS}>
        {/* Baris MBank */}
        <div className="px-3.5 py-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#ECFDF3] text-[#005C47] inline-flex items-center justify-center shrink-0">
                <Landmark className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="text-[13px] font-semibold text-[#142323] leading-tight truncate">MBank</p>
                <p className="text-[11px] text-[#4B5D5C] leading-tight tabular-nums truncate">
                  {hasCheckpoint.mbank
                    ? 'Disesuaikan manual'
                    : `Otomatis ${formatIDR(autoOpening.mbank)}`}
                </p>
              </div>
            </div>
            {hasCheckpoint.mbank && (
              <button
                type="button"
                onClick={() => handleReset('mbank')}
                className="w-8 h-8 rounded-full bg-[#F4F4F6] text-[#6B7280] hover:text-[#142323] inline-flex items-center justify-center shrink-0"
                aria-label="Hapus checkpoint MBank bulan ini"
                title="Kembalikan ke otomatis"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <CurrencyField
              ariaLabel="Checkpoint saldo awal MBank"
              value={cpMbankDraft}
              onChange={setCpMbankDraft}
              className="flex-1 min-w-0"
            />
            <button
              type="button"
              onClick={() => handleApply('mbank', cpMbankDraft)}
              className="h-9 px-4 rounded-full bg-[#005C47] text-white text-xs font-semibold tabular-nums hover:bg-[#004A39] active:scale-[0.98] transition-colors shrink-0"
            >
              Simpan
            </button>
          </div>
        </div>

        {/* Baris Wallet */}
        <div className="px-3.5 py-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#FFFBEB] text-[#92400E] inline-flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="text-[13px] font-semibold text-[#142323] leading-tight truncate">Wallet</p>
                <p className="text-[11px] text-[#4B5D5C] leading-tight tabular-nums truncate">
                  {hasCheckpoint.wallet
                    ? 'Disesuaikan manual'
                    : `Otomatis ${formatIDR(autoOpening.wallet)}`}
                </p>
              </div>
            </div>
            {hasCheckpoint.wallet && (
              <button
                type="button"
                onClick={() => handleReset('wallet')}
                className="w-8 h-8 rounded-full bg-[#F4F4F6] text-[#6B7280] hover:text-[#142323] inline-flex items-center justify-center shrink-0"
                aria-label="Hapus checkpoint Wallet bulan ini"
                title="Kembalikan ke otomatis"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <CurrencyField
              ariaLabel="Checkpoint saldo awal Wallet"
              value={cpWalletDraft}
              onChange={setCpWalletDraft}
              className="flex-1 min-w-0"
            />
            <button
              type="button"
              onClick={() => handleApply('wallet', cpWalletDraft)}
              className="h-9 px-4 rounded-full bg-[#005C47] text-white text-xs font-semibold tabular-nums hover:bg-[#004A39] active:scale-[0.98] transition-colors shrink-0"
            >
              Simpan
            </button>
          </div>
        </div>
      </div>

      <p className="px-3.5 pt-1 text-[11px] text-[#6B7280] leading-snug">
        Menyamakan saldo awal bulan terpilih dengan saldo aktual tanpa mengubah riwayat sebelumnya.
      </p>
    </section>
  );
}

export default function RecapTab({
  state,
  presets,
  sinkingFunds,
  monthlyPlan,
  shoppingList,
  selectedMonth,
  onChangeMonth,
  onUpdateInitialBalance,
  onSetMonthlyCheckpoint,
  onImportState,
  onImportPresets,
  onImportSinkingFunds,
  onImportMonthlyPlan,
  onImportShoppingList,
  onOpenManagePresets,
}: RecapTabProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [walletDraft, setWalletDraft] = useState<string>(String(state.initialBalance.wallet));
  const [mbankDraft, setMbankDraft] = useState<string>(String(state.initialBalance.mbank));
  const [hideMbank, setHideMbank] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HIDE_MBANK_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [cacheCount, setCacheCount] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (typeof caches !== 'undefined') {
      caches
        .keys()
        .then((keys) => setCacheCount(keys.length))
        .catch(() => setCacheCount(null));
    }
  }, []);

  const ledger = useMemo(
    () => computeMonthlyLedger(state, selectedMonth),
    [state, selectedMonth]
  );

  const storageSizeKB = useMemo(() => {
    try {
      const bytes = new Blob([JSON.stringify(state)]).size;
      return (bytes / 1024).toFixed(1);
    } catch {
      return '0.0';
    }
  }, [state]);

  const handleToggleHideMbank = () => {
    setHideMbank((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HIDE_MBANK_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    setStatusMessage({
      type: 'success',
      text: 'Preferensi privasi saldo MBank diperbarui.',
    });
  };

  const handleSaveInitial = (e: React.FormEvent) => {
    e.preventDefault();
    const wallet = Number(walletDraft.replace(/\D/g, '')) || 0;
    const mbank = Number(mbankDraft.replace(/\D/g, '')) || 0;
    onUpdateInitialBalance({ wallet, mbank });
    setStatusMessage({ type: 'success', text: 'Saldo awal basis ledger berhasil diperbarui.' });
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
    const json = serializeBackupJSON(
      state,
      now,
      presets,
      sinkingFunds,
      monthlyPlan,
      shoppingList
    );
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
      const importedPresets = parseBackupPresets(text);
      const importedFunds = parseBackupSinkingFunds(text);
      const importedPlan = parseBackupMonthlyPlan(text);
      const importedShopping = parseBackupShoppingList(text);
      onImportState(parsed);
      if (importedPresets) {
        onImportPresets(importedPresets);
      }
      if (importedFunds) {
        onImportSinkingFunds(importedFunds);
      }
      if (importedPlan) {
        onImportMonthlyPlan(importedPlan);
      }
      if (importedShopping) {
        onImportShoppingList(importedShopping);
      }
      setWalletDraft(String(parsed.initialBalance.wallet));
      setMbankDraft(String(parsed.initialBalance.mbank));
      const extras: string[] = [];
      if (importedPresets) extras.push(`${importedPresets.length} preset`);
      if (importedFunds) extras.push(`${importedFunds.length} target`);
      if (importedPlan) extras.push(`${importedPlan.planItems.length} pos plotting`);
      if (importedShopping) extras.push(`${importedShopping.length} barang belanja`);
      setStatusMessage({
        type: 'success',
        text:
          extras.length > 0
            ? `Berhasil mengimpor ${parsed.transactions.length} transaksi, ${extras.join(', ')}.`
            : `Berhasil mengimpor ${parsed.transactions.length} transaksi.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file backup.',
      });
    }
  };

  const handleCheckUpdate = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) await reg.update();
      }
      setStatusMessage({
        type: 'success',
        text: 'Pemeriksaan pembaruan PWA selesai.',
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Gagal memeriksa pembaruan PWA.',
      });
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Header Sistem (selaras mars-sparkling & soft-polished) */}
      <header className="flex items-center justify-between gap-2 pt-0.5 px-0.5">
        <div className="min-w-0">
          <h1 className="text-lg font-bold tracking-[-0.02em] text-[#142323] truncate">
            Sistem
          </h1>
        </div>

        <div className="inline-flex items-center bg-white border border-[#005C47]/10 shadow-[0_1px_2px_rgba(12,34,32,0.05)] rounded-full p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, -1))}
            className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#005C47] hover:bg-[#ECFDF3] active:scale-[0.96] transition-transform"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="px-1.5 text-[11px] font-semibold text-[#142323] min-w-[84px] text-center whitespace-nowrap tabular-nums">
            {formatMonthLabel(selectedMonth)}
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, 1))}
            className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#005C47] hover:bg-[#ECFDF3] active:scale-[0.96] transition-transform"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {statusMessage && (
        <div
          role="status"
          className={`rounded-xl px-3 py-2 text-[11px] font-semibold leading-snug ${
            statusMessage.type === 'success'
              ? 'bg-[#ECFDF3] text-[#166534]'
              : 'bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Grup 1: Ekspor & Cadangan (selaras mars-sparkling & soft-polished) */}
      <section aria-labelledby="sys-backup-heading">
        <h2 id="sys-backup-heading" className={SECTION_LABEL_CLASS}>
          Ekspor & Cadangan
        </h2>
        <div className={GROUP_CARD_CLASS}>
          <button
            type="button"
            onClick={handleExportCSV}
            className="w-full px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-2.5 text-left hover:bg-[#F7FAF9] active:bg-[#EFF5F3] transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#ECFDF3] text-[#005C47] inline-flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="text-[13px] font-semibold text-[#142323] leading-tight truncate">
                  Export CSV
                </p>
                <p className="text-[11px] text-[#4B5D5C] leading-tight truncate tabular-nums">
                  Bulan {selectedMonth}
                </p>
              </div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-[#8DA09C] shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleExportJSON}
            className="w-full px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-2.5 text-left hover:bg-[#F7FAF9] active:bg-[#EFF5F3] transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#ECFDF3] text-[#005C47] inline-flex items-center justify-center shrink-0">
                <Download className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="text-[13px] font-semibold text-[#142323] leading-tight truncate">
                  Backup JSON
                </p>
                <p className="text-[11px] text-[#4B5D5C] leading-tight truncate">
                  Timestamp detail & zona waktu lokal
                </p>
              </div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-[#8DA09C] shrink-0" aria-hidden="true" />
          </button>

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
            className="w-full px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-2.5 text-left hover:bg-[#F7FAF9] active:bg-[#EFF5F3] transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#FFF7ED] text-[#C2410C] inline-flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="text-[13px] font-semibold text-[#142323] leading-tight truncate">
                  Pulihkan dari Backup JSON
                </p>
                <p className="text-[11px] text-[#4B5D5C] leading-tight truncate">
                  Impor file cadangan ke perangkat ini
                </p>
              </div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-[#8DA09C] shrink-0" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Grup 2: Checkpoint Saldo Awal */}
      <MonthlyCheckpointGroup
        key={selectedMonth}
        monthKey={selectedMonth}
        autoOpening={ledger.autoOpeningBalance}
        currentOpening={ledger.openingBalance}
        hasCheckpoint={ledger.hasCheckpoint}
        onSaveCheckpoint={onSetMonthlyCheckpoint}
        onNotify={setStatusMessage}
      />

      {/* Grup 3: Saldo Awal Basis (Continuous Ledger) */}
      <section aria-labelledby="sys-base-heading">
        <h2 id="sys-base-heading" className={SECTION_LABEL_CLASS}>
          Saldo Awal Basis
        </h2>
        <form onSubmit={handleSaveInitial} className={GROUP_CARD_CLASS}>
          <div className="px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-2.5">
            <label htmlFor="init-wallet" className="text-[13px] font-semibold text-[#142323] shrink-0">
              Wallet Awal
            </label>
            <CurrencyField
              id="init-wallet"
              value={walletDraft}
              onChange={setWalletDraft}
              align="right"
              className="w-44"
            />
          </div>

          <div className="px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-2.5">
            <label htmlFor="init-mbank" className="text-[13px] font-semibold text-[#142323] shrink-0">
              MBank Awal
            </label>
            <CurrencyField
              id="init-mbank"
              value={mbankDraft}
              onChange={setMbankDraft}
              align="right"
              className="w-44"
            />
          </div>

          <div className="px-3.5 py-2.5">
            <button
              type="submit"
              className="w-full h-9 rounded-full bg-[#005C47] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#004A39] active:scale-[0.98] transition-colors"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Simpan Saldo Awal</span>
            </button>
          </div>
        </form>
        <p className="px-3.5 pt-1 text-[11px] text-[#6B7280] leading-snug">
          Titik awal perhitungan otomatis bulan ke bulan (bukan saldo bulan aktif).
        </p>
      </section>

      {/* Grup 4: Preferensi */}
      <section aria-labelledby="sys-pref-heading">
        <h2 id="sys-pref-heading" className={SECTION_LABEL_CLASS}>
          Preferensi
        </h2>
        <div className={GROUP_CARD_CLASS}>
          <div className="px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#F4F4F6] text-[#142323] inline-flex items-center justify-center shrink-0">
                {hideMbank ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="text-[13px] font-semibold text-[#142323] leading-tight truncate">
                  Sembunyikan Saldo MBank
                </p>
                <p className="text-[11px] text-[#4B5D5C] leading-tight truncate">
                  Masking nominal di tab Harian
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={hideMbank}
              aria-label="Sembunyikan saldo MBank"
              onClick={handleToggleHideMbank}
              className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${
                hideMbank ? 'bg-[#005C47]' : 'bg-[#E5E7EB]'
              }`}
            >
              <span
                className={`block w-5.5 h-5.5 rounded-full bg-white shadow-xs transition-transform ${
                  hideMbank ? 'translate-x-5.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenManagePresets}
            className="w-full px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-2.5 text-left hover:bg-[#F7FAF9] active:bg-[#EFF5F3] transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#ECFDF3] text-[#005C47] inline-flex items-center justify-center shrink-0">
                <Bookmark className="w-4 h-4" aria-hidden="true" />
              </span>
              <p className="text-[13px] font-semibold text-[#142323] leading-tight truncate">
                Preset Transaksi
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-semibold text-[#4B5D5C] tabular-nums">
                {presets.length} preset
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#8DA09C]" aria-hidden="true" />
            </div>
          </button>
        </div>
      </section>

      {/* Grup 5: Info PWA & Cache */}
      <section aria-labelledby="sys-pwa-heading">
        <h2 id="sys-pwa-heading" className={SECTION_LABEL_CLASS}>
          Info PWA & Cache
        </h2>
        <div className={GROUP_CARD_CLASS}>
          <div className="px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-2.5">
            <span className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 ${
                  isOnline
                    ? 'bg-[#ECFDF3] text-[#16A34A]'
                    : 'bg-[#FEF2F2] text-[#DC2626]'
                }`}
              >
                {isOnline ? (
                  <Wifi className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <WifiOff className="w-4 h-4" aria-hidden="true" />
                )}
              </span>
              <span className="text-[13px] font-semibold text-[#142323] leading-tight truncate">
                Koneksi
              </span>
            </span>
            <span className="text-xs font-semibold text-[#4B5D5C] shrink-0">
              {isOnline ? 'Online' : 'Offline'}
            </span>
          </div>

          <div className="px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-2.5">
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#F4F4F6] text-[#4B5D5C] inline-flex items-center justify-center shrink-0">
                <HardDrive className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[13px] font-semibold text-[#142323] leading-tight truncate">
                Data Lokal
              </span>
            </span>
            <span className="text-xs font-semibold text-[#4B5D5C] tabular-nums shrink-0">
              {state.transactions.length} tx · ~{storageSizeKB} KB
            </span>
          </div>

          <div className="px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-2.5">
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#F4F4F6] text-[#4B5D5C] inline-flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[13px] font-semibold text-[#142323] leading-tight truncate">
                Cache Workbox
              </span>
            </span>
            <span className="text-xs font-semibold text-[#4B5D5C] tabular-nums shrink-0">
              {cacheCount !== null ? `${cacheCount} bucket` : 'Tidak tersedia'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleCheckUpdate}
            className="w-full px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-2.5 text-left hover:bg-[#F7FAF9] active:bg-[#EFF5F3] transition-colors"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#ECFDF3] text-[#005C47] inline-flex items-center justify-center shrink-0">
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[13px] font-semibold text-[#005C47] leading-tight truncate">
                Cek Pembaruan PWA
              </span>
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-[#8DA09C] shrink-0" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
