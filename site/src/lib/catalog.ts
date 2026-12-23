/** The contract with the sync Lambda. Documented in docs/catalog-format.md. */
export interface Book {
  id: string;
  isbn: string | null;
  title: string;
  author: string;
  priceCents: number;
  qty: number;
  category: string;
  language: string;
  description: string;
  cover: string | null;
  featured: boolean;
  /** Which drawn cover to use when there is no image. Chosen from the id if absent. */
  placeholder: string | null;
}

export const CATALOG_URL = '/data/catalog.json';

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const wholeNumber = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

function parseBook(raw: unknown): Book | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const id = text(r.id);
  const title = text(r.title);
  if (!id || !title || !wholeNumber(r.priceCents) || r.priceCents === 0 || !wholeNumber(r.qty)) {
    return null;
  }
  return {
    id,
    title,
    priceCents: r.priceCents,
    qty: r.qty,
    isbn: text(r.isbn) || null,
    author: text(r.author),
    category: text(r.category),
    language: text(r.language),
    description: text(r.description),
    cover: text(r.cover) || null,
    featured: r.featured === true,
    placeholder: text(r.placeholder) || null,
  };
}

/** Skips a bad or repeated row, so one mistake can't take the whole shop down. */
export function parseCatalog(raw: unknown): Book[] {
  const rows = (raw as { books?: unknown } | null)?.books;
  if (!Array.isArray(rows)) throw new Error('catalog.json has no "books" list');
  const books = new Map<string, Book>();
  for (const row of rows) {
    const book = parseBook(row);
    if (book && !books.has(book.id)) books.set(book.id, book);
  }
  return [...books.values()];
}

export async function loadCatalog(): Promise<Book[]> {
  const res = await fetch(CATALOG_URL);
  if (!res.ok) throw new Error(`catalog.json returned ${res.status}`);
  return parseCatalog(await res.json());
}

/** Lower-cases Latin text and drops its accents. Gurmukhi vowel signs are kept. */
const fold = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function searchBooks(books: Book[], query: string, category: string): Book[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const isbnQuery = query.replace(/[\s-]/g, '').toUpperCase();
  const looksLikeIsbn = /^\d{9,12}[\dX]$/.test(isbnQuery);
  return books.filter((b) => {
    if (category && b.category !== category) return false;
    if (looksLikeIsbn) return b.isbn?.replace(/-/g, '').toUpperCase() === isbnQuery;
    const haystack = fold(`${b.title} ${b.author}`);
    return words.every((w) => haystack.includes(w));
  });
}

/** Categories in the order they first appear in the sheet. */
export const categoriesOf = (books: Book[]): string[] => [
  ...new Set(books.map((b) => b.category).filter(Boolean)),
];

export const featuredBook = (books: Book[]): Book | undefined =>
  books.find((b) => b.featured && b.qty > 0) ?? books.find((b) => b.qty > 0) ?? books[0];

export const bookUrl = (id: string): string => `/book/?id=${encodeURIComponent(id)}`;

export const usd = (cents: number): string => `$${(cents / 100).toFixed(2)}`;
