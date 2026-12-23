import type { Book } from './catalog.ts';

/** Book id to quantity. Prices are never stored: they always come from the catalog. */
export type Basket = Record<string, number>;

export interface Line {
  book: Book;
  qty: number;
}

/** Orders must be above this, not equal to it. */
export const FREE_SHIPPING_ABOVE_CENTS = 4900;

const KEY = 'gk-basket';
const CHANGED = 'basket-changed';

export function parseBasket(json: string | null): Basket {
  const basket: Basket = Object.create(null);
  try {
    const raw: unknown = JSON.parse(json ?? '{}');
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return basket;
    for (const [id, qty] of Object.entries(raw)) {
      if (Number.isSafeInteger(qty) && qty > 0) basket[id] = qty;
    }
  } catch {
    // Unreadable storage counts as an empty basket.
  }
  return basket;
}

/** Matches a basket to current stock, and says in words what had to change. */
export function reconcile(basket: Basket, books: Book[]): { lines: Line[]; notices: string[] } {
  const byId = new Map(books.map((b) => [b.id, b]));
  const lines: Line[] = [];
  const notices: string[] = [];
  for (const [id, wanted] of Object.entries(basket)) {
    const book = byId.get(id);
    if (!book) {
      notices.push('A book in your basket is no longer for sale, so we removed it.');
    } else if (book.qty === 0) {
      notices.push(`${book.title} has sold out, so we removed it.`);
    } else {
      if (wanted > book.qty) {
        notices.push(`Only ${book.qty} of ${book.title} left, so we lowered the quantity.`);
      }
      lines.push({ book, qty: Math.min(wanted, book.qty) });
    }
  }
  return { lines, notices };
}

export const subtotalCents = (lines: Line[]): number =>
  lines.reduce((sum, l) => sum + l.qty * l.book.priceCents, 0);

export const hasFreeShipping = (cents: number): boolean => cents > FREE_SHIPPING_ABOVE_CENTS;

export const itemCount = (basket: Basket): number =>
  Object.values(basket).reduce((a, b) => a + b, 0);

// Used when the browser blocks storage, so the basket still works on one page.
let memory: string | null = null;

export function readBasket(): Basket {
  try {
    return parseBasket(localStorage.getItem(KEY) ?? memory);
  } catch {
    return parseBasket(memory);
  }
}

export function saveBasket(basket: Basket): void {
  const json = JSON.stringify(basket);
  try {
    localStorage.setItem(KEY, json);
    memory = null;
  } catch {
    memory = json;
  }
  window.dispatchEvent(new Event(CHANGED));
}

export const qtyInBasket = (id: string): number => readBasket()[id] ?? 0;

/** Sets a quantity between 0 and what is in stock. 0 removes the book. */
export function setQty(book: Book, qty: number): void {
  const basket = readBasket();
  const next = Math.min(Math.max(0, qty), book.qty);
  if (next === 0) delete basket[book.id];
  else basket[book.id] = next;
  saveBasket(basket);
}

/** Runs on changes made on this page and in other tabs. */
export function onBasketChange(run: () => void): void {
  window.addEventListener(CHANGED, run);
  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) run();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) run();
  });
}
