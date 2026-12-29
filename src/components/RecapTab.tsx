import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Save,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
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

const HIDE_MBANK_KEY = 'kas_harian_hide_mbank_v1';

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
          Checkpoint Saldo Awal · {formatMonthLabel(monthKey)}
        </h2>
        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
          Opsional untuk menyamakan saldo awal bulan ini dengan saldo aktual tanpa menghapus riwayat bulan sebelumnya.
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

  const handleCheckUpdate = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) await reg.update();
      }
      setStatusMessage({
        type: 'success',
        text: 'Pemeriksaan pembaruan PWA selesai. Muat ulang bila tersedia versi baru.',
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
      {/* Header Sistem */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-[var(--ink-primary)] truncate">
            Sistem & Utilitas
          </h1>
          <p className="text-[11px] text-[var(--ink-muted)] truncate">
            Backup, restore, checkpoint & info PWA
          </p>
        </div>

        <div className="flex items-center gap-0.5 bg-[var(--surface-card)] rounded-2xl p-1 shrink-0">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, -1))}
            className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-[var(--ink-primary)] hover:bg-[var(--bg-app)]"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="px-2 text-xs font-semibold text-[var(--ink-primary)] min-w-[92px] text-center whitespace-nowrap">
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

      {/* 1. Export & Backup (iOS Friendly) */}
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

      {/* 2. Checkpoint Saldo Awal Bulan Ini */}
      <MonthlyCheckpointCard
        key={selectedMonth}
        monthKey={selectedMonth}
        autoOpening={ledger.autoOpeningBalance}
        currentOpening={ledger.openingBalance}
        hasCheckpoint={ledger.hasCheckpoint}
        onSaveCheckpoint={onSetMonthlyCheckpoint}
        onNotify={setStatusMessage}
      />

      {/* 3. Saldo Awal Basis (Continuous Ledger) */}
      <section className="bg-[var(--surface-card)] rounded-3xl p-4">
        <h2 className="text-sm font-bold text-[var(--ink-primary)]">
          Saldo Awal Basis (Continuous Ledger)
        </h2>
        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
          Titik awal perhitungan otomatis bulan ke bulan (bukan saldo bulan yang sedang dibuka).
        </p>

        <form onSubmit={handleSaveInitial} className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="init-wallet"
                className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1"
              >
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
              <label
                htmlFor="init-mbank"
                className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1"
              >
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

      {/* 4. Preferensi */}
      <section className="bg-[var(--surface-card)] rounded-3xl p-4 space-y-2.5">
        <h2 className="text-sm font-bold text-[var(--ink-primary)]">Preferensi</h2>
        <div className="flex items-center justify-between gap-3 py-1">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--ink-primary)]">
              Sembunyikan Saldo MBank
            </p>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Masking angka utama & saldo awal di tab Harian
            </p>
          </div>
          <button
            type="button"
            aria-pressed={hideMbank}
            onClick={handleToggleHideMbank}
            className={`inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-xl text-xs font-semibold shrink-0 transition-colors ${
              hideMbank
                ? 'bg-[#005C47] text-white'
                : 'bg-[var(--bg-app)] text-[var(--ink-primary)]'
            }`}
          >
            {hideMbank ? (
              <>
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Aktif</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tampil</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* 5. Info PWA & Cache */}
      <section className="bg-[var(--surface-card)] rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--ink-primary)]">Info PWA & Cache</h2>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
              isOnline ? 'bg-[#DDF1EB] text-[#005C47]' : 'bg-[#FCEFEB] text-[#A63B30]'
            }`}
          >
            {isOnline ? (
              <>
                <Wifi className="w-3 h-3" aria-hidden="true" />
                <span>Online</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3 h-3" aria-hidden="true" />
                <span>Offline</span>
              </>
            )}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 tabular-nums">
          <div className="rounded-2xl bg-[var(--bg-app)] p-3">
            <p className="text-[10px] font-semibold text-[var(--ink-muted)] inline-flex items-center gap-1">
              <HardDrive className="w-3 h-3" aria-hidden="true" />
              Data Lokal
            </p>
            <p className="mt-0.5 text-sm font-bold text-[var(--ink-primary)]">
              {state.transactions.length} tx
            </p>
            <p className="text-[10px] text-[var(--ink-muted)]">~{storageSizeKB} KB tersimpan</p>
          </div>

          <div className="rounded-2xl bg-[var(--bg-app)] p-3">
            <p className="text-[10px] font-semibold text-[var(--ink-muted)]">Cache PWA</p>
            <p className="mt-0.5 text-sm font-bold text-[var(--ink-primary)]">
              {cacheCount !== null ? `${cacheCount} bucket` : 'Tidak tersedia'}
            </p>
            <p className="text-[10px] text-[var(--ink-muted)]">Mode offline Workbox</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCheckUpdate}
          className="w-full min-h-[42px] rounded-2xl bg-[#F1F6F5] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center justify-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
          <span>Cek Pembaruan PWA</span>
        </button>
      </section>
    </div>
  );
}
