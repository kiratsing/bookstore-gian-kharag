import { loadCatalog, usd } from '../lib/catalog.ts';
import type { Book } from '../lib/catalog.ts';
import { onBasketChange } from '../lib/basket.ts';
import { coverFor } from '../lib/cover.ts';
import { byId, h } from '../lib/dom.ts';
import { addButton, redraw, stockNote } from '../lib/parts.ts';

const page = byId('book');
const id = new URLSearchParams(location.search).get('id');

function details(book: Book): Node[] {
  const facts = [book.language, book.category, book.isbn && `ISBN ${book.isbn}`].filter(Boolean);
  return [
    h('div', {}, coverFor(book)),
    h(
      'div',
      { class: 'book-words' },
      h('h1', {}, book.title),
      h('div', { class: 'book-author' }, book.author),
      h('div', { class: 'book-price' }, usd(book.priceCents), ' ', h('span', { class: 'note' }, stockNote(book))),
      h('p', {}, book.description),
      addButton(book),
      h(
        'div',
        { class: 'book-facts' },
        h('div', {}, facts.join(' · ')),
        'Regular or expedited shipping. All sales are final.',
      ),
    ),
  ];
}

const message = (title: string, words: string) =>
  page.replaceChildren(h('div', { class: 'book-words' }, h('h1', {}, title), h('p', {}, words)));

loadCatalog()
  .then((books) => {
    const book = books.find((b) => b.id === id);
    if (!book) {
      document.title = 'Book not found | Gian Kharag';
      message('Book not found', 'This book may have been taken off the site.');
      return;
    }
    document.title = `${book.title} | Gian Kharag`;
    const draw = () => redraw(page, ...details(book));
    draw();
    onBasketChange(draw);
  })
  .catch((err: unknown) => {
    console.error(err);
    message("We couldn't load this book", 'Please reload the page.');
  });
