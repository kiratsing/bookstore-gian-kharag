import type { Book } from './catalog.ts';
import { qtyInBasket, setQty } from './basket.ts';
import { byId, h } from './dom.ts';

/** Reads a short message to screen readers. */
export function announce(message: string): void {
  byId('live').textContent = message;
}

/** "Add to basket", or the reason the book can't be added. */
export function addButton(book: Book, wide = false): HTMLElement {
  const inBasket = qtyInBasket(book.id);
  if (inBasket >= book.qty) {
    return h('div', { class: wide ? 'no-add wide' : 'no-add' }, book.qty ? 'All in your basket' : 'Sold out');
  }
  return h(
    'button',
    {
      type: 'button',
      class: wide ? 'button wide' : 'button',
      'data-focus': `add-${book.id}`,
      'aria-label': `Add ${book.title} to basket`,
      click: () => {
        setQty(book, qtyInBasket(book.id) + 1);
        announce(`${book.title} added to your basket`);
      },
    },
    'Add to basket',
  );
}

export const stockNote = (book: Book): string => (book.qty === 1 ? 'Last copy' : '');

/** Replaces content without losing the keyboard user's place. */
export function redraw(target: HTMLElement, ...content: Node[]): void {
  const key = target.contains(document.activeElement)
    ? (document.activeElement as HTMLElement).dataset.focus
    : undefined;
  target.replaceChildren(...content);
  if (!key) return;
  const same = target.querySelector<HTMLElement>(`[data-focus="${CSS.escape(key)}"]:not(:disabled)`);
  if (same) same.focus({ preventScroll: true });
  else {
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
}
