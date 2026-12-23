import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { hasFreeShipping, parseBasket, reconcile, subtotalCents } from '../src/lib/basket.ts';
import { categoriesOf, featuredBook, parseCatalog, searchBooks, usd } from '../src/lib/catalog.ts';
import { CheckoutError, startCheckout } from '../src/lib/checkout.ts';

const sample = JSON.parse(await readFile(new URL('../sample-data/catalog.json', import.meta.url), 'utf8'));
const books = parseCatalog(sample);
const row = (over: object) => ({ id: 'X', title: 'T', priceCents: 1000, qty: 2, ...over });
const parse = (...rows: unknown[]) => parseCatalog({ books: rows });

test('every sample book is valid', () => {
  assert.equal(books.length, sample.books.length);
});

test('a bad row is skipped and the rest still load', () => {
  const bad = [
    null,
    row({ id: '' }),
    row({ title: ' ' }),
    row({ priceCents: 0 }),
    row({ priceCents: 9.5 }),
    row({ priceCents: '1000' }),
    row({ qty: -1 }),
  ];
  assert.deepEqual(parse(...bad, row({ id: 'OK' })).map((b) => b.id), ['OK']);
});

test('the first of two rows with one id wins', () => {
  assert.deepEqual(parse(row({ title: 'A' }), row({ title: 'B' })).map((b) => b.title), ['A']);
});

test('a file without books is an error, not an empty shop', () => {
  assert.throws(() => parseCatalog({}));
  assert.throws(() => parseCatalog(null));
});

test('search matches title, author, Gurmukhi, accents and ISBN', () => {
  const titles = (q: string, c = '') => searchBooks(books, q, c).map((b) => b.title);
  assert.deepEqual(titles('gurm'), ['My First Gurmukhi']);
  assert.deepEqual(titles('GILL phul'), ['Phulkari Patterns']);
  assert.deepEqual(titles('ਪੰਜ'), ['ਪੰਜ ਦਰਿਆ']);
  assert.equal(titles('', 'Fiction').length, 2);
  assert.equal(titles('').length, books.length);
  const isbn = parse(row({ isbn: '978-0-306-40615-7', title: 'Café' }));
  assert.equal(searchBooks(isbn, '9780306406157', '').length, 1);
  assert.equal(searchBooks(isbn, 'cafe', '').length, 1);
});

test('categories keep the order of the sheet', () => {
  assert.deepEqual(categoriesOf(books), ['History', 'Art', 'Fiction', 'Cooking', 'Children']);
});

test('a sold-out book is not featured', () => {
  const list = parse(row({ id: 'A', qty: 0, featured: true }), row({ id: 'B' }));
  assert.equal(featuredBook(list)?.id, 'B');
});

test('a damaged saved basket is treated as empty', () => {
  for (const bad of [null, '', '{', '[]', 'null', '{"A":-1,"B":"2","C":1.5}']) {
    assert.deepEqual(Object.keys(parseBasket(bad)), []);
  }
  assert.equal(parseBasket('{"A":2}').A, 2);
});

test('the basket follows stock', () => {
  const { lines, notices } = reconcile({ 'GK-0003': 5, 'GK-0006': 1, gone: 1, 'GK-0001': 2 }, books);
  assert.deepEqual(lines.map((l) => [l.book.id, l.qty]), [['GK-0003', 1], ['GK-0001', 2]]);
  assert.equal(notices.length, 3);
  assert.equal(subtotalCents(lines), 1700 + 4800);
});

test('free shipping starts above $49, not at it', () => {
  assert.equal(hasFreeShipping(4900), false);
  assert.equal(hasFreeShipping(4901), true);
  assert.equal(usd(4901), '$49.01');
});

test('checkout sends ids and quantities only, and accepts only https', async (t) => {
  const lines = [{ book: books[0]!, qty: 2 }];
  let reply = Response.json({ url: 'https://checkout.stripe.com/c/x' });
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => reply);
  assert.equal(await startCheckout('/api/checkout', lines), 'https://checkout.stripe.com/c/x');
  const init = fetchMock.mock.calls[0]!.arguments[1] as RequestInit;
  assert.deepEqual(JSON.parse(init.body as string), { items: [{ id: 'GK-0001', qty: 2 }] });
  reply = new Response('', { status: 409 });
  await assert.rejects(startCheckout('/api/checkout', lines), CheckoutError);
  reply = Response.json({ url: 'javascript:alert(1)' });
  await assert.rejects(startCheckout('/api/checkout', lines));
});
