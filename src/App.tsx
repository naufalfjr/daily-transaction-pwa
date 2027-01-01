import { lazy, Suspense, useMemo, useState } from 'react';
import { BottomNav, type ActiveTab } from './components/BottomNav';
import { CekActModal } from './components/CekActModal';
import { DailyTab } from './components/DailyTab';
import { PresetManagerSheet } from './components/PresetManagerSheet';
import { TransactionSheet } from './components/TransactionSheet';
import { useLedgerStore } from './hooks/useLedgerStore';
import type { Transaction } from './types/finance';
import { computeMonthlyLedger, getCurrentMonthKey } from './utils/ledger';
import {
  loadMonthlyPlan,
  saveMonthlyPlan,
  type MonthlyPlanState,
} from './utils/monthlyPlan';
import { loadPresets, savePresets, type TransactionPreset } from './utils/presets';
import {
  loadShoppingList,
  saveShoppingList,
  type ShoppingItem,
} from './utils/shoppingList';
import {
  loadSinkingFunds,
  saveSinkingFunds,
  type SinkingFund,
} from './utils/sinkingFunds';
import { isEffectivelyLocked, isPastDate } from './utils/uiHelpers';

const RecapTab = lazy(() => import('./components/RecapTab'));
const InsightTab = lazy(() => import('./components/InsightTab'));
const TargetsTab = lazy(() => import('./components/TargetsTab'));

export function App() {
  const {
    state,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    toggleTransactionLock,
    toggleDateLock,
    updateInitialBalance,
    setMonthlyCheckpoint,
    importState,
  } = useLedgerStore();

  const [activeTab, setActiveTab] = useState<ActiveTab>('daily');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());
  const [sheetOpen, setSheetOpen] = useState<boolean>(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [duplicateTx, setDuplicateTx] = useState<Transaction | null>(null);
  const [cekActOpen, setCekActOpen] = useState<boolean>(false);
  const [presets, setPresets] = useState<TransactionPreset[]>(() => loadPresets());
  const [presetSheetOpen, setPresetSheetOpen] = useState<boolean>(false);
  const [sinkingFunds, setSinkingFunds] = useState<SinkingFund[]>(() => loadSinkingFunds());
  const [monthlyPlan, setMonthlyPlan] = useState<MonthlyPlanState>(() => loadMonthlyPlan());
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>(() => loadShoppingList());
  // Override buka-kunci sementara untuk hari lewat (tidak merusak flag isLocked di localStorage)
  const [manualUnlockedDates, setManualUnlockedDates] = useState<Record<string, boolean>>({});

  const handleChangePresets = (next: TransactionPreset[]) => {
    setPresets(next);
    savePresets(next);
  };

  const handleChangeSinkingFunds = (next: SinkingFund[]) => {
    setSinkingFunds(next);
    saveSinkingFunds(next);
  };

  const handleChangeMonthlyPlan = (next: MonthlyPlanState) => {
    setMonthlyPlan(next);
    saveMonthlyPlan(next);
  };

  const handleChangeShoppingList = (next: ShoppingItem[]) => {
    setShoppingList(next);
    saveShoppingList(next);
  };

  const adjustTargetBalance = (deltas: Record<string, number>) => {
    const entries = Object.entries(deltas).filter(([, d]) => d !== 0);
    if (entries.length === 0) return;
    setSinkingFunds((prev) => {
      const next = prev.map((f) => {
        const delta = deltas[f.id];
        if (!delta) return f;
        return {
          ...f,
          terkumpulNominal: Math.max(0, f.terkumpulNominal + delta),
          updatedAt: Date.now(),
        };
      });
      saveSinkingFunds(next);
      return next;
    });
  };

  const handleToggleDateLock = (date: string, shouldLock: boolean) => {
    if (isPastDate(date)) {
      if (shouldLock) {
        setManualUnlockedDates((prev) => {
          const next = { ...prev };
          delete next[date];
          return next;
        });
        toggleDateLock(date, true);
      } else {
        setManualUnlockedDates((prev) => ({ ...prev, [date]: true }));
        if (state.transactions.some((t) => t.date === date && t.isLocked)) {
          toggleDateLock(date, false);
        }
      }
      return;
    }
    toggleDateLock(date, shouldLock);
  };

  const handleUnlockAutoDay = (date: string) => {
    setManualUnlockedDates((prev) => ({ ...prev, [date]: true }));
  };

  const currentLedger = useMemo(
    () => computeMonthlyLedger(state, selectedMonth),
    [state, selectedMonth]
  );

  const handleOpenAdd = () => {
    setEditingTx(null);
    setDuplicateTx(null);
    setSheetOpen(true);
  };

  const handleEditTransaction = (tx: Transaction) => {
    setDuplicateTx(null);
    setEditingTx(tx);
    setSheetOpen(true);
  };

  const handleDuplicateTransaction = (tx: Transaction) => {
    setEditingTx(null);
    setDuplicateTx(tx);
    setSheetOpen(true);
  };

  const handleSaveTransaction = (
    txInput: Omit<Transaction, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      const existing = state.transactions.find((t) => t.id === existingId);
      if (existing) {
        // Sinkronisasi delta terkumpulNominal jika transaksi terhubung ke target
        const deltas: Record<string, number> = {};
        if (existing.linkedTargetId) {
          deltas[existing.linkedTargetId] =
            (deltas[existing.linkedTargetId] ?? 0) - Math.abs(existing.amount);
        }
        if (txInput.linkedTargetId) {
          deltas[txInput.linkedTargetId] =
            (deltas[txInput.linkedTargetId] ?? 0) + Math.abs(txInput.amount);
        }
        adjustTargetBalance(deltas);

        updateTransaction({
          ...existing,
          ...txInput,
        });
      }
    } else {
      if (txInput.linkedTargetId) {
        adjustTargetBalance({
          [txInput.linkedTargetId]: Math.abs(txInput.amount),
        });
      }
      addTransaction(txInput);
    }

    // Pastikan posisi scroll beranda/feed tetap di atas setelah menyimpan transaksi
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    });
  };

  const handleDeleteTransaction = (id: string) => {
    const existing = state.transactions.find((t) => t.id === id);
    if (existing?.linkedTargetId) {
      adjustTargetBalance({
        [existing.linkedTargetId]: -Math.abs(existing.amount),
      });
    }
    deleteTransaction(id);
  };

  const handleSaveBulk = (items: Omit<Transaction, 'id' | 'createdAt'>[]) => {
    for (const item of items) {
      addTransaction(item);
    }
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    });
  };

  const handleCreateAdjustment = (diff: number, date: string) => {
    addTransaction({
      date,
      type: 'adjustment',
      title: 'Penyesuaian Selisih Kas',
      amount: diff,
      account: 'wallet',
      category: 'Slh',
      isLocked: false,
    });
  };

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip bg-[var(--bg-app)] text-[var(--ink-primary)] transition-colors">
      <main className="w-full max-w-lg mx-auto px-3.5 sm:px-4 pt-3 pb-32 overflow-x-clip">
        {activeTab === 'daily' ? (
          <DailyTab
            state={state}
            monthlyPlan={monthlyPlan}
            selectedMonth={selectedMonth}
            manualUnlockedDates={manualUnlockedDates}
            onChangeMonth={setSelectedMonth}
            onEditTransaction={handleEditTransaction}
            onDuplicateTransaction={handleDuplicateTransaction}
            onDeleteTransaction={handleDeleteTransaction}
            onToggleTxLock={toggleTransactionLock}
            onToggleDateLock={handleToggleDateLock}
            onOpenAdd={handleOpenAdd}
            onOpenCekAct={() => setCekActOpen(true)}
            onOpenCheckpoint={() => setActiveTab('recap')}
          />
        ) : activeTab === 'insight' ? (
          <Suspense
            fallback={
              <div className="bg-[var(--surface-card)] rounded-3xl p-6 text-center text-xs text-[var(--ink-muted)]">
                Memuat dashboard insight...
              </div>
            }
          >
            <InsightTab state={state} />
          </Suspense>
        ) : activeTab === 'target' ? (
          <Suspense
            fallback={
              <div className="bg-[var(--surface-card)] rounded-3xl p-6 text-center text-xs text-[var(--ink-muted)]">
                Memuat daftar target...
              </div>
            }
          >
            <TargetsTab
              funds={sinkingFunds}
              plan={monthlyPlan}
              shoppingList={shoppingList}
              transactions={state.transactions}
              onChangeFunds={handleChangeSinkingFunds}
              onChangePlan={handleChangeMonthlyPlan}
              onChangeShoppingList={handleChangeShoppingList}
              onAddTransaction={addTransaction}
              onAddTransactionsBulk={(txs) => {
                for (const tx of txs) addTransaction(tx);
              }}
              onAdjustTargetBalance={(targetId, delta) =>
                adjustTargetBalance({ [targetId]: delta })
              }
            />
          </Suspense>
        ) : (
          <Suspense
            fallback={
              <div className="bg-[var(--surface-card)] rounded-3xl p-6 text-center text-xs text-[var(--ink-muted)]">
                Memuat ringkasan rekap...
              </div>
            }
          >
            <RecapTab
              state={state}
              presets={presets}
              sinkingFunds={sinkingFunds}
              monthlyPlan={monthlyPlan}
              shoppingList={shoppingList}
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              onUpdateInitialBalance={updateInitialBalance}
              onSetMonthlyCheckpoint={setMonthlyCheckpoint}
              onImportState={importState}
              onImportPresets={handleChangePresets}
              onImportSinkingFunds={handleChangeSinkingFunds}
              onImportMonthlyPlan={handleChangeMonthlyPlan}
              onImportShoppingList={handleChangeShoppingList}
              onOpenManagePresets={() => setPresetSheetOpen(true)}
            />
          </Suspense>
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenAdd={handleOpenAdd}
      />

      {sheetOpen && (
        <TransactionSheet
          key={editingTx?.id ?? (duplicateTx ? `dup-${duplicateTx.id}` : 'new')}
          editingTx={editingTx}
          presetTx={duplicateTx}
          presets={presets}
          sinkingFunds={sinkingFunds}
          onOpenManagePresets={() => setPresetSheetOpen(true)}
          isAutoLocked={
            editingTx
              ? !editingTx.isLocked && isEffectivelyLocked(editingTx, manualUnlockedDates)
              : false
          }
          onUnlockAutoDay={handleUnlockAutoDay}
          onClose={() => {
            setSheetOpen(false);
            setDuplicateTx(null);
          }}
          onSave={handleSaveTransaction}
          onSaveBulk={handleSaveBulk}
          onDelete={handleDeleteTransaction}
        />
      )}

      {presetSheetOpen && (
        <PresetManagerSheet
          presets={presets}
          transactions={state.transactions}
          onChangePresets={handleChangePresets}
          onClose={() => setPresetSheetOpen(false)}
        />
      )}

      {cekActOpen && (
        <CekActModal
          selectedMonth={selectedMonth}
          systemWalletBalance={currentLedger.closingBalance.wallet}
          onClose={() => setCekActOpen(false)}
          onCreateAdjustment={handleCreateAdjustment}
        />
      )}
    </div>
  );
}

export default App;
