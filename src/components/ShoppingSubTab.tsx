import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import {
  getCategoryColor,
  getCategoryMeta,
  USER_EXPENSE_CATEGORIES,
} from '../constants/categories';
import type {
  AccountType,
  ExpenseCategoryCode,
  Transaction,
} from '../types/finance';
import { formatIDR, getTodayISO } from '../utils/ledger';
import {
  generateShoppingItemId,
  type ShoppingItem,
} from '../utils/shoppingList';
import { CompactDatePicker } from './CompactDatePicker';

const SOFT_CARD_CLASS =
  'bg-white rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.06)]';

interface ShoppingSubTabProps {
  items: ShoppingItem[];
  onChangeItems: (next: ShoppingItem[]) => void;
  onCheckoutTransactions: (txs: Omit<Transaction, 'id' | 'createdAt'>[]) => void;
}

type CheckoutMode = 'single' | 'category' | 'item';

export function ShoppingSubTab({
  items,
  onChangeItems,
  onCheckoutTransactions,
}: ShoppingSubTabProps) {
  const [nameDraft, setNameDraft] = useState<string>('');
  const [priceDraft, setPriceDraft] = useState<string>('');
  const [catDraft, setCatDraft] = useState<ExpenseCategoryCode>('Rmh');
  const [addCatOpen, setAddCatOpen] = useState<boolean>(false);
  const addCatRef = useRef<HTMLDivElement>(null);
  const [catPickerItemId, setCatPickerItemId] = useState<string | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(false);
  const [notice, setNotice] = useState<string>('');

  useEffect(() => {
    if (!addCatOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (addCatRef.current && !addCatRef.current.contains(e.target as Node)) {
        setAddCatOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [addCatOpen]);

  const uncheckedItems = useMemo(
    () => items.filter((it) => !it.checked).sort((a, b) => b.createdAt - a.createdAt),
    [items]
  );
  const checkedItems = useMemo(
    () => items.filter((it) => it.checked).sort((a, b) => b.createdAt - a.createdAt),
    [items]
  );

  const summary = useMemo(() => {
    let checkedTotal = 0;
    let allTotal = 0;
    for (const it of items) {
      const sub = it.harga * it.qty;
      allTotal += sub;
      if (it.checked) checkedTotal += sub;
    }
    return {
      checkedCount: checkedItems.length,
      uncheckedCount: uncheckedItems.length,
      checkedTotal,
      allTotal,
    };
  }, [items, checkedItems.length, uncheckedItems.length]);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameDraft.trim();
    if (!cleanName) return;
    const harga = Number(priceDraft.replace(/\D/g, '')) || 0;
    const nextItem: ShoppingItem = {
      id: generateShoppingItemId(),
      nama: cleanName,
      harga: Math.max(0, Math.round(harga)),
      qty: 1,
      kategori: catDraft,
      checked: false,
      createdAt: Date.now(),
    };
    onChangeItems([nextItem, ...items]);
    setNameDraft('');
    setPriceDraft('');
    if (notice) setNotice('');
  };

  const handleToggleCheck = (id: string) => {
    onChangeItems(
      items.map((it) => (it.id === id ? { ...it, checked: !it.checked } : it))
    );
  };

  const handleUpdateQty = (id: string, delta: number) => {
    onChangeItems(
      items.map((it) =>
        it.id === id ? { ...it, qty: Math.max(1, it.qty + delta) } : it
      )
    );
  };

  const handleUpdatePrice = (id: string, raw: string) => {
    const harga = Number(raw.replace(/\D/g, '')) || 0;
    onChangeItems(
      items.map((it) => (it.id === id ? { ...it, harga: Math.round(harga) } : it))
    );
  };

  const handleUpdateCategory = (id: string, nextCat: ExpenseCategoryCode) => {
    onChangeItems(
      items.map((it) => (it.id === id ? { ...it, kategori: nextCat } : it))
    );
    setCatPickerItemId(null);
  };

  const handleDeleteItem = (id: string) => {
    onChangeItems(items.filter((it) => it.id !== id));
    if (catPickerItemId === id) setCatPickerItemId(null);
  };

  const renderRow = (item: ShoppingItem) => {
    const catMeta = getCategoryMeta(item.kategori);
    const catColor = getCategoryColor(item.kategori);
    const subtotal = item.harga * item.qty;
    const isCatOpen = catPickerItemId === item.id;

    return (
      <div
        key={item.id}
        className={`px-3.5 py-2.5 space-y-2 transition-colors ${
          item.checked ? 'bg-[#F4FAF6]' : 'bg-white'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {/* Checkbox bulat */}
          <button
            type="button"
            onClick={() => handleToggleCheck(item.id)}
            aria-pressed={item.checked}
            aria-label={item.checked ? `Batalkan centang ${item.nama}` : `Centang ${item.nama}`}
            className={`mt-0.5 w-6 h-6 rounded-full shrink-0 inline-flex items-center justify-center transition-colors ${
              item.checked
                ? 'bg-[#005C47] text-white'
                : 'border border-[#B8C6C3] bg-white hover:border-[#005C47]'
            }`}
          >
            {item.checked && <Check className="w-3.5 h-3.5 stroke-[2.75]" aria-hidden="true" />}
          </button>

          {/* Info barang */}
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                <span
                  className={`text-[13px] font-semibold leading-tight truncate ${
                    item.checked ? 'text-[#005C47]' : 'text-[#142323]'
                  }`}
                >
                  {item.nama}
                </span>
                <button
                  type="button"
                  onClick={() => setCatPickerItemId(isCatOpen ? null : item.id)}
                  style={{ backgroundColor: catColor.softBg, color: catColor.softText }}
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold leading-none shrink-0 active:scale-95 transition-transform"
                  aria-label={`Ubah kategori ${item.nama}`}
                >
                  {catMeta.shortLabel}
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteItem(item.id)}
                className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#8DA09C] hover:text-[#A63B30] hover:bg-[#FCEFEB] shrink-0"
                aria-label={`Hapus ${item.nama}`}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Kontrol qty & harga inline */}
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center bg-[#F4F7F6] rounded-full p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleUpdateQty(item.id, -1)}
                  className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[#4B5D5C] hover:bg-white active:scale-95"
                  aria-label={`Kurangi jumlah ${item.nama}`}
                >
                  <Minus className="w-3 h-3" aria-hidden="true" />
                </button>
                <span className="w-6 text-center text-xs font-bold text-[#142323] tabular-nums">
                  {item.qty}
                </span>
                <button
                  type="button"
                  onClick={() => handleUpdateQty(item.id, 1)}
                  className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[#005C47] hover:bg-white active:scale-95"
                  aria-label={`Tambah jumlah ${item.nama}`}
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 min-w-0">
                <div className="w-28 h-8 px-2.5 rounded-full bg-[#F7FAF9] border border-[#005C47]/15 flex items-center gap-1 focus-within:bg-white focus-within:border-[#005C47]/45">
                  <span className="text-[10px] font-semibold text-[#6B7E7B] shrink-0">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label={`Harga satuan ${item.nama}`}
                    value={item.harga > 0 ? String(item.harga) : ''}
                    placeholder="0"
                    onChange={(e) => handleUpdatePrice(item.id, e.target.value)}
                    className="w-full min-w-0 bg-transparent text-[16px] sm:text-xs font-semibold text-right text-[#142323] tabular-nums placeholder:text-[#9AA8A5] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {item.qty > 1 && item.harga > 0 && (
              <p className="text-[10px] text-[#4B5D5C] text-right tabular-nums">
                Subtotal: <strong className="text-[#142323]">{formatIDR(subtotal)}</strong>
              </p>
            )}

            {/* Quick inline category switcher */}
            {isCatOpen && (
              <div className="pt-1 flex flex-wrap gap-1">
                {USER_EXPENSE_CATEGORIES.map((c) => {
                  const active = c.code === item.kategori;
                  const tk = getCategoryColor(c.code);
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => handleUpdateCategory(item.id, c.code)}
                      style={
                        active
                          ? { backgroundColor: tk.solidBg, color: tk.solidText }
                          : { backgroundColor: tk.softBg, color: tk.softText }
                      }
                      className="px-2.5 h-7 rounded-full text-[10px] font-semibold active:scale-95 transition-transform"
                    >
                      {c.shortLabel}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. Kartu Ringkasan Atas (Live Cart) */}
      <section
        aria-label="Ringkasan keranjang belanja"
        className="bg-[#005C47] text-white rounded-[24px] p-4 space-y-3 shadow-[0_1px_2px_rgba(0,92,71,0.12),0_10px_24px_-14px_rgba(0,92,71,0.45)]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-white/80">
              Total Keranjang ({summary.checkedCount} item)
            </p>
            <p className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums truncate">
              {formatIDR(summary.checkedTotal)}
            </p>
          </div>
          {summary.uncheckedCount > 0 && summary.allTotal > summary.checkedTotal && (
            <span className="px-2.5 py-1 rounded-full bg-white/15 text-[10px] font-semibold text-white/90 whitespace-nowrap shrink-0 tabular-nums">
              Est. {formatIDR(summary.allTotal)}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={summary.checkedCount === 0 || summary.checkedTotal <= 0}
          onClick={() => setCheckoutOpen(true)}
          className="w-full h-10 rounded-full bg-[#E0F354] text-[#142219] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-95 active:scale-[0.98] transition-transform disabled:opacity-45 disabled:cursor-not-allowed tabular-nums"
        >
          <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Catat ke Harian ({formatIDR(summary.checkedTotal)})</span>
        </button>
      </section>

      {notice && (
        <div
          role="status"
          className="rounded-xl bg-[#ECFDF3] px-3 py-2 text-[11px] font-semibold text-[#005C47]"
        >
          {notice}
        </div>
      )}

      {/* 2. Form Tambah Cepat */}
      <form
        noValidate
        onSubmit={handleAddItem}
        className="bg-white rounded-[20px] border border-[rgba(17,24,39,0.06)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-2.5 space-y-2"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder="Tambah barang (mis. Sabun cuci)"
            aria-label="Nama barang belanja"
            className="flex-1 min-w-0 h-9 px-3.5 rounded-full bg-[#F7FAF9] border border-[#005C47]/15 text-[16px] sm:text-xs text-[#142323] placeholder:text-[#8DA09C] focus:bg-white focus:border-[#005C47]/45 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!nameDraft.trim()}
            aria-label="Tambah ke daftar belanja"
            className="w-9 h-9 rounded-full bg-[#005C47] text-white inline-flex items-center justify-center shrink-0 hover:bg-[#004A39] active:scale-95 transition-colors disabled:opacity-40"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="h-9 px-3 rounded-full bg-[#F7FAF9] border border-[#005C47]/15 flex items-center gap-1 focus-within:bg-white focus-within:border-[#005C47]/45">
            <span className="text-[11px] font-semibold text-[#6B7E7B] shrink-0">Rp</span>
            <input
              type="text"
              inputMode="numeric"
              value={priceDraft}
              onChange={(e) => setPriceDraft(e.target.value.replace(/\D/g, ''))}
              placeholder="Harga (opsional)"
              aria-label="Harga barang opsional"
              className="w-full min-w-0 bg-transparent text-[16px] sm:text-xs font-semibold text-[#142323] tabular-nums placeholder:text-[#8DA09C] placeholder:font-normal focus:outline-none"
            />
          </div>

          <div ref={addCatRef} className="relative">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={addCatOpen}
              aria-label="Pilih kategori barang baru"
              onClick={() => setAddCatOpen((prev) => !prev)}
              className="w-full h-9 px-3 rounded-full bg-[#F7FAF9] border border-[#005C47]/15 text-xs font-semibold text-[#142323] inline-flex items-center justify-between gap-1.5 hover:bg-white focus:outline-none focus:border-[#005C47]/45"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: getCategoryColor(catDraft).barColor }}
                />
                <span className="truncate">{getCategoryMeta(catDraft).shortLabel}</span>
              </span>
              <ChevronDown
                aria-hidden="true"
                className={`w-3.5 h-3.5 text-[#6B7E7B] shrink-0 transition-transform ${
                  addCatOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {addCatOpen && (
              <div
                role="listbox"
                aria-label="Daftar kategori"
                className="absolute right-0 mt-1.5 w-44 rounded-2xl bg-white border border-[rgba(17,24,39,0.08)] shadow-[0_12px_32px_rgba(12,34,32,0.14)] z-30 py-1 overflow-hidden"
              >
                {USER_EXPENSE_CATEGORIES.map((c) => {
                  const active = c.code === catDraft;
                  const tk = getCategoryColor(c.code);
                  return (
                    <button
                      key={c.code}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setCatDraft(c.code);
                        setAddCatOpen(false);
                      }}
                      className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#ECFDF3] text-[#005C47]'
                          : 'text-[#142323] hover:bg-[#F7FAF9]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: tk.barColor }}
                        />
                        <span className="truncate">{c.shortLabel}</span>
                      </span>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </form>

      {/* 3. Daftar Barang Belanja */}
      {items.length === 0 ? (
        <section className={`${SOFT_CARD_CLASS} p-6 text-center space-y-2`}>
          <div className="w-10 h-10 rounded-xl bg-[#ECFDF3] text-[#005C47] inline-flex items-center justify-center mx-auto">
            <ShoppingCart className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-bold text-[#142323]">Daftar belanja masih kosong</h2>
          <p className="text-xs text-[#4B5D5C] leading-relaxed">
            Catat barang yang akan dibeli, centang saat masuk keranjang, lalu checkout langsung ke tab Harian.
          </p>
        </section>
      ) : (
        <div className="space-y-3.5">
          {uncheckedItems.length > 0 && (
            <section className="space-y-1.5">
              <h2 className="px-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
                Perlu Dibeli ({uncheckedItems.length})
              </h2>
              <div className={`${SOFT_CARD_CLASS} overflow-hidden divide-y divide-[rgba(17,24,39,0.06)]`}>
                {uncheckedItems.map(renderRow)}
              </div>
            </section>
          )}

          {checkedItems.length > 0 && (
            <section className="space-y-1.5">
              <h2 className="px-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#005C47]">
                Di Keranjang ({checkedItems.length})
              </h2>
              <div className={`${SOFT_CARD_CLASS} overflow-hidden divide-y divide-[rgba(17,24,39,0.06)]`}>
                {checkedItems.map(renderRow)}
              </div>
            </section>
          )}
        </div>
      )}

      {/* 4. Bottom Sheet Checkout */}
      {checkoutOpen && (
        <ShoppingCheckoutSheet
          checkedItems={checkedItems}
          onClose={() => setCheckoutOpen(false)}
          onConfirm={(txs, clearChecked) => {
            onCheckoutTransactions(txs);
            if (clearChecked) {
              onChangeItems(items.filter((it) => !it.checked));
            }
            setCheckoutOpen(false);
            setNotice(`Berhasil mencatat ${txs.length} transaksi belanja ke tab Harian.`);
          }}
        />
      )}
    </div>
  );
}

interface ShoppingCheckoutSheetProps {
  checkedItems: ShoppingItem[];
  onClose: () => void;
  onConfirm: (
    txs: Omit<Transaction, 'id' | 'createdAt'>[],
    clearChecked: boolean
  ) => void;
}

function ShoppingCheckoutSheet({
  checkedItems,
  onClose,
  onConfirm,
}: ShoppingCheckoutSheetProps) {
  const [mode, setMode] = useState<CheckoutMode>('single');
  const [account, setAccount] = useState<AccountType>('wallet');
  const [date, setDate] = useState<string>(() => getTodayISO());
  const [clearAfter, setClearAfter] = useState<boolean>(true);

  const defaultSingleTitle = useMemo(() => {
    const names = checkedItems.map((it) => it.nama).slice(0, 3);
    const suffix = checkedItems.length > 3 ? ', ...' : '';
    return `Belanja (${names.join(', ')}${suffix})`;
  }, [checkedItems]);

  const [singleTitle, setSingleTitle] = useState<string>(defaultSingleTitle);
  const [singleCategory, setSingleCategory] = useState<ExpenseCategoryCode>(() => {
    const counts = new Map<ExpenseCategoryCode, number>();
    for (const it of checkedItems) {
      counts.set(it.kategori, (counts.get(it.kategori) ?? 0) + it.harga * it.qty);
    }
    let top: ExpenseCategoryCode = 'Rmh';
    let topVal = -1;
    for (const [k, v] of counts.entries()) {
      if (v > topVal) {
        topVal = v;
        top = k;
      }
    }
    return top;
  });

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const previewTxs = useMemo<Omit<Transaction, 'id' | 'createdAt'>[]>(() => {
    const priced = checkedItems.filter((it) => it.harga * it.qty > 0);
    if (priced.length === 0) return [];

    if (mode === 'single') {
      const total = priced.reduce((s, it) => s + it.harga * it.qty, 0);
      return [
        {
          date,
          type: 'expense',
          title: singleTitle.trim() || defaultSingleTitle,
          amount: total,
          account,
          category: singleCategory,
          isLocked: false,
        },
      ];
    }

    if (mode === 'category') {
      const grouped = new Map<ExpenseCategoryCode, { names: string[]; total: number }>();
      for (const it of priced) {
        const g = grouped.get(it.kategori) ?? { names: [], total: 0 };
        g.names.push(it.nama);
        g.total += it.harga * it.qty;
        grouped.set(it.kategori, g);
      }
      return Array.from(grouped.entries()).map(([cat, g]) => {
        const meta = getCategoryMeta(cat);
        const sample = g.names.slice(0, 2).join(', ');
        const more = g.names.length > 2 ? ', ...' : '';
        return {
          date,
          type: 'expense' as const,
          title: `Belanja ${meta.shortLabel} (${sample}${more})`,
          amount: g.total,
          account,
          category: cat,
          isLocked: false,
        };
      });
    }

    // mode === 'item'
    return priced.map((it) => ({
      date,
      type: 'expense' as const,
      title: it.qty > 1 ? `${it.nama} (x${it.qty})` : it.nama,
      amount: it.harga * it.qty,
      account,
      category: it.kategori,
      isLocked: false,
    }));
  }, [checkedItems, mode, date, account, singleTitle, defaultSingleTitle, singleCategory]);

  const totalPreview = previewTxs.reduce((s, tx) => s + tx.amount, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#142323]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-sheet-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-[24px] border border-[rgba(17,24,39,0.06)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] max-h-[90dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-4 pt-2.5 pb-2.5 border-b border-[rgba(17,24,39,0.06)]">
          <div aria-hidden="true" className="w-9 h-1 rounded-full bg-[#D1DBD8] mx-auto mb-2 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <h2 id="checkout-sheet-title" className="text-[15px] font-bold text-[#142323]">
              Catat ke Harian
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#4B5D5C] hover:bg-[#F4F7F6]"
              aria-label="Tutup checkout belanja"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (previewTxs.length === 0) return;
            onConfirm(previewTxs, clearAfter);
          }}
          className="px-4 pt-3 pb-2 space-y-3"
        >
          {/* 3 Mode Simpan */}
          <div className="grid grid-cols-3 gap-0.5 bg-[#F4F7F6] p-0.5 rounded-full h-9">
            {(
              [
                { value: 'single', label: '1 Transaksi' },
                { value: 'category', label: 'Per Kategori' },
                { value: 'item', label: 'Per Item' },
              ] as { value: CheckoutMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setMode(opt.value)}
                className={`rounded-full text-[11px] font-semibold transition-all whitespace-nowrap ${
                  mode === opt.value
                    ? 'bg-white text-[#005C47] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-[#4B5D5C]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {mode === 'single' && (
            <div className="space-y-2">
              <div>
                <label
                  htmlFor="checkout-title"
                  className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1"
                >
                  Judul Transaksi
                </label>
                <input
                  id="checkout-title"
                  type="text"
                  value={singleTitle}
                  onChange={(e) => setSingleTitle(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-full border border-[#005C47]/15 bg-[#F7FAF9] text-[16px] sm:text-sm text-[#142323] focus:bg-white focus:border-[#005C47]/45 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-cat"
                  className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1"
                >
                  Kategori Utama
                </label>
                <select
                  id="checkout-cat"
                  value={singleCategory}
                  onChange={(e) => setSingleCategory(e.target.value as ExpenseCategoryCode)}
                  className="w-full h-10 px-3.5 rounded-full border border-[#005C47]/15 bg-[#F7FAF9] text-[16px] sm:text-sm font-semibold text-[#142323] focus:bg-white focus:border-[#005C47]/45 focus:outline-none"
                >
                  {USER_EXPENSE_CATEGORIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Tanggal & Akun */}
          <div className="grid grid-cols-2 gap-2 items-end">
            <div>
              <label
                htmlFor="checkout-date"
                className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1"
              >
                Tanggal
              </label>
              <CompactDatePicker id="checkout-date" value={date} onChange={setDate} />
            </div>
            <div>
              <span className="block px-1 text-[11px] font-semibold text-[#4B5D5C] mb-1">
                Akun
              </span>
              <div className="grid grid-cols-2 gap-0.5 bg-[#F4F7F6] p-0.5 rounded-full h-10">
                <button
                  type="button"
                  onClick={() => setAccount('wallet')}
                  className={`rounded-full text-[11px] font-semibold transition-all ${
                    account === 'wallet'
                      ? 'bg-white text-[#142323] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-[#4B5D5C]'
                  }`}
                >
                  Wallet
                </button>
                <button
                  type="button"
                  onClick={() => setAccount('mbank')}
                  className={`rounded-full text-[11px] font-semibold transition-all ${
                    account === 'mbank'
                      ? 'bg-white text-[#005C47] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-[#4B5D5C]'
                  }`}
                >
                  MBank
                </button>
              </div>
            </div>
          </div>

          {/* Preview Transaksi */}
          <div className="rounded-2xl bg-[#F7FAF9] border border-[rgba(17,24,39,0.06)] overflow-hidden divide-y divide-[rgba(17,24,39,0.06)] max-h-36 overflow-y-auto">
            {previewTxs.map((tx, idx) => {
              const meta = getCategoryMeta(tx.category);
              const tk = getCategoryColor(tx.category);
              return (
                <div
                  key={`${tx.title}-${idx}`}
                  className="px-3.5 py-2 flex items-center justify-between gap-2 text-[11px]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-[#142323] truncate">{tx.title}</span>
                    <span
                      style={{ backgroundColor: tk.softBg, color: tk.softText }}
                      className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold shrink-0"
                    >
                      {meta.shortLabel}
                    </span>
                  </div>
                  <span className="font-bold text-[#142323] tabular-nums shrink-0">
                    {formatIDR(tx.amount)}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Toggle bersihkan item tercentang */}
          <label className="flex items-center justify-between gap-2 px-1 text-xs text-[#4B5D5C] cursor-pointer">
            <span>Hapus barang tercentang setelah dicatat</span>
            <input
              type="checkbox"
              checked={clearAfter}
              onChange={(e) => setClearAfter(e.target.checked)}
              className="w-4 h-4 accent-[#005C47]"
            />
          </label>

          <button
            type="submit"
            disabled={previewTxs.length === 0}
            className="w-full h-11 rounded-full bg-[#005C47] hover:bg-[#004A39] text-white text-sm font-semibold active:scale-[0.98] transition-colors disabled:opacity-50 tabular-nums"
          >
            Simpan {previewTxs.length} Transaksi ({formatIDR(totalPreview)})
          </button>
        </form>
      </div>
    </div>
  );
}
