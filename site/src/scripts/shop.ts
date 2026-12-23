import { bookUrl, categoriesOf, featuredBook, loadCatalog, searchBooks, usd } from '../lib/catalog.ts';
import type { Book } from '../lib/catalog.ts';
import { onBasketChange } from '../lib/basket.ts';
import { coverFor } from '../lib/cover.ts';
import { byId, h } from '../lib/dom.ts';
import { addButton, redraw, stockNote } from '../lib/parts.ts';

const PAGE_SIZE = 24;
const search = byId<HTMLInputElement>('search');
const grid = byId('grid');
const more = byId('more');
const status = byId('status');

const params = new URLSearchParams(location.search);
let category = params.get('category') ?? '';
let limit = PAGE_SIZE;
search.value = params.get('q') ?? '';

function hero(book: Book): Node[] {
  return [
    h(
      'div',
      { class: 'hero-words' },
      h('h1', {}, h('a', { href: bookUrl(book.id) }, book.title)),
      h('div', { class: 'hero-author' }, book.author),
      h('p', {}, book.description),
      h('div', { class: 'hero-buy' }, addButton(book), h('span', {}, usd(book.priceCents))),
    ),
    h('a', { class: 'hero-cover', href: bookUrl(book.id), 'aria-label': book.title }, coverFor(book)),
  ];
}

function card(book: Book): HTMLElement {
  return h(
    'article',
    { class: 'card' },
    // The title below is the same link, so this one is skipped by keyboard and screen reader.
    h('a', { href: bookUrl(book.id), tabindex: '-1', 'aria-hidden': 'true' }, coverFor(book)),
    h('h2', {}, h('a', { href: bookUrl(book.id) }, book.title)),
    h('div', { class: 'muted' }, book.author),
    h('div', { class: 'price' }, usd(book.priceCents), ' ', h('span', { class: 'note' }, stockNote(book))),
    addButton(book, true),
  );
}

function start(books: Book[]): void {
  const categories = categoriesOf(books);
  if (!categories.includes(category)) category = '';

  const tabs = ['', ...categories].map((name) =>
    h(
      'button',
      {
        type: 'button',
        click: () => {
          category = name;
          filtersChanged();
        },
      },
      name || 'All',
    ),
  );
  byId('categories').replaceChildren(...tabs);

  const draw = () => {
    const found = searchBooks(books, search.value, category);
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-pressed', String((['', ...categories][i] ?? '') === category));
    });
    redraw(grid, ...found.slice(0, limit).map(card));
    more.hidden = found.length <= limit;
    status.textContent = found.length ? '' : 'No books match your search.';
  };

  const filtersChanged = () => {
    limit = PAGE_SIZE;
    const next = new URLSearchParams();
    if (search.value.trim()) next.set('q', search.value.trim());
    if (category) next.set('category', category);
    history.replaceState(null, '', next.size ? `?${next}` : location.pathname);
    draw();
  };

  const featured = featuredBook(books);
  const drawHero = () => {
    if (featured) redraw(byId('hero'), ...hero(featured));
  };

  search.addEventListener('input', filtersChanged);
  more.addEventListener('click', () => {
    const firstNew = limit;
    limit += PAGE_SIZE;
    draw();
    grid.children[firstNew]?.querySelector<HTMLElement>('h2 a')?.focus();
  });
  onBasketChange(() => {
    drawHero();
    draw();
  });
  drawHero();
  draw();
}

loadCatalog()
  .then(start)
  .catch((err: unknown) => {
    console.error(err);
    byId('hero-band').hidden = true;
    status.textContent = "We couldn't load the books. Please reload the page.";
  });
