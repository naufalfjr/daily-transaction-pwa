import type { ExpenseCategoryCode } from '../types/finance';

export const SHOPPING_LIST_STORAGE_KEY = 'shopping_list_v1';

export interface ShoppingItem {
  id: string;
  nama: string;
  harga: number;
  qty: number;
  kategori: ExpenseCategoryCode;
  checked: boolean;
  createdAt: number;
}

const VALID_CATEGORIES = new Set<ExpenseCategoryCode>([
  'Kns',
  'Trs',
  'Prb',
  'Rmh',
  'Tgh',
  'Top',
  'Kes',
]);

export function generateShoppingItemId(): string {
  return `shop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function sanitizeShoppingList(raw: unknown): ShoppingItem[] {
  if (!Array.isArray(raw)) return [];
  const result: ShoppingItem[] = [];
  const seenIds = new Set<string>();

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const r = entry as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id.trim() || seenIds.has(r.id)) continue;
    if (typeof r.nama !== 'string' || !r.nama.trim()) continue;

    const harga =
      typeof r.harga === 'number' && Number.isFinite(r.harga) && r.harga >= 0
        ? Math.round(r.harga)
        : 0;
    const qty =
      typeof r.qty === 'number' && Number.isFinite(r.qty) && r.qty >= 1
        ? Math.round(r.qty)
        : 1;
    const kategori: ExpenseCategoryCode =
      typeof r.kategori === 'string' && VALID_CATEGORIES.has(r.kategori as ExpenseCategoryCode)
        ? (r.kategori as ExpenseCategoryCode)
        : 'Rmh';
    const checked = Boolean(r.checked);
    const createdAt =
      typeof r.createdAt === 'number' && Number.isFinite(r.createdAt)
        ? r.createdAt
        : Date.now();

    seenIds.add(r.id);
    result.push({
      id: r.id,
      nama: r.nama.trim(),
      harga,
      qty,
      kategori,
      checked,
      createdAt,
    });
  }

  return result;
}

export function loadShoppingList(): ShoppingItem[] {
  try {
    const raw = localStorage.getItem(SHOPPING_LIST_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeShoppingList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveShoppingList(items: ShoppingItem[]): void {
  try {
    localStorage.setItem(SHOPPING_LIST_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}
