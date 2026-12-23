import { Banknote, CheckCircle2, Landmark } from 'lucide-react';
import type { AccountBalance } from '../types/finance';
import { formatIDR } from '../utils/ledger';

interface BalanceCardsProps {
  closingBalance: AccountBalance;
  openingBalance: AccountBalance;
  hasCheckpoint?: { wallet: boolean; mbank: boolean };
  onOpenCekAct: () => void;
}

export function BalanceCards({
  closingBalance,
  openingBalance,
  hasCheckpoint,
  onOpenCekAct,
}: BalanceCardsProps) {
  return (
    <section aria-label="Ringkasan saldo akun" className="grid grid-cols-2 gap-2.5 min-w-0">
      {/* Kartu Saldo MBank - Color-Block Flat */}
      <div
        style={{ backgroundColor: 'var(--mbank-bg)', color: 'var(--mbank-text)' }}
        className="rounded-3xl p-4 flex flex-col justify-between min-w-0 transition-colors"
      >
        <div className="flex items-center justify-between gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold min-w-0">
            <Landmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">MBank</span>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-current/15 text-[10px] font-semibold shrink-0">
            <span className="opacity-100">Rekening</span>
          </span>
        </div>

        <div className="mt-3 min-w-0">
          <p className="text-base font-bold tracking-tight tabular-nums truncate">
            {formatIDR(closingBalance.mbank)}
          </p>
          <p className="mt-1 text-[11px] font-medium opacity-80 tabular-nums truncate">
            Awal: {formatIDR(openingBalance.mbank)}
          </p>
          {hasCheckpoint?.mbank && (
            <span
              style={{
                backgroundColor: 'var(--badge-highlight-bg, rgba(255,255,255,0.2))',
                color: 'var(--badge-highlight-text, currentColor)',
              }}
              className="mt-1.5 inline-block max-w-full truncate px-2 py-0.5 rounded-full text-[10px] font-semibold"
            >
              Checkpoint
            </span>
          )}
        </div>
      </div>

      {/* Kartu Saldo Wallet (Cash) - Color-Block Flat */}
      <div
        style={{ backgroundColor: 'var(--wallet-bg)', color: 'var(--wallet-text)' }}
        className="rounded-3xl p-4 flex flex-col justify-between min-w-0 transition-colors"
      >
        <div className="flex items-center justify-between gap-1 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold min-w-0">
            <Banknote className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Wallet</span>
          </span>
          <button
            type="button"
            onClick={onOpenCekAct}
            className="inline-flex items-center gap-1 px-2 py-1 min-h-[26px] shrink-0 rounded-full bg-white/90 text-[10px] font-bold text-[#132220] hover:bg-white active:scale-95 transition-transform whitespace-nowrap"
            aria-label="Cek fisik cash Wallet (Cek Act)"
          >
            <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Cek Act</span>
          </button>
        </div>

        <div className="mt-3 min-w-0">
          <p className="text-base font-bold tracking-tight tabular-nums truncate">
            {formatIDR(closingBalance.wallet)}
          </p>
          <p className="mt-1 text-[11px] font-medium opacity-85 tabular-nums truncate">
            Awal: {formatIDR(openingBalance.wallet)}
          </p>
          {hasCheckpoint?.wallet && (
            <span
              style={{
                backgroundColor: 'var(--badge-highlight-bg, rgba(255,255,255,0.85))',
                color: 'var(--badge-highlight-text, #132220)',
              }}
              className="mt-1.5 inline-block max-w-full truncate px-2 py-0.5 rounded-full text-[10px] font-semibold"
            >
              Checkpoint
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
