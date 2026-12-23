import {
  FREE_SHIPPING_ABOVE_CENTS,
  hasFreeShipping,
  itemCount,
  onBasketChange,
  readBasket,
  reconcile,
  saveBasket,
  setQty,
  subtotalCents,
} from '../lib/basket.ts';
import type { Line } from '../lib/basket.ts';
import { bookUrl, loadCatalog, usd } from '../lib/catalog.ts';
import type { Book } from '../lib/catalog.ts';
import { CheckoutError, startCheckout } from '../lib/checkout.ts';
import { coverFor } from '../lib/cover.ts';
import { byId, h } from '../lib/dom.ts';
import { announce, redraw } from '../lib/parts.ts';

const endpoint: string | undefined = import.meta.env.PUBLIC_CHECKOUT_URL;
const linesBox = byId('lines');
const button = byId<HTMLButtonElement>('checkout');
const problem = byId('problem');
const notice = byId('notice');

function row({ book, qty }: Line): HTMLElement {
  const step = (label: string, sign: string, next: number, off: boolean) =>
    h(
      'button',
      {
        type: 'button',
        class: 'step',
        'aria-label': label,
        'data-focus': `${sign}${book.id}`,
        disabled: off,
        click: () => {
          setQty(book, next);
          announce(next ? `${book.title}, quantity ${next}` : `${book.title} removed`);
        },
      },
      sign,
    );
  return h(
    'div',
    { class: 'line' },
    h('a', { href: bookUrl(book.id), tabindex: '-1', 'aria-hidden': 'true' }, coverFor(book)),
    h(
      'div',
      {},
      h('h2', {}, h('a', { href: bookUrl(book.id) }, book.title)),
      h('div', { class: 'muted' }, book.author),
      h(
        'div',
        { class: 'steps' },
        step(`Remove one ${book.title}`, '−', qty - 1, false),
        h('span', {}, String(qty)),
        step(`Add one ${book.title}`, '+', qty + 1, qty >= book.qty),
      ),
    ),
    h('div', { class: 'line-total' }, usd(qty * book.priceCents)),
  );
}

function start(books: Book[]): void {
  let lines: Line[] = [];

  const draw = () => {
    const result = reconcile(readBasket(), books);
    lines = result.lines;
    if (result.notices.length) {
      notice.textContent = result.notices.join(' ');
      // Saving draws again, this time with nothing left to correct.
      saveBasket(Object.fromEntries(lines.map((l) => [l.book.id, l.qty])));
      return;
    }
    const subtotal = subtotalCents(lines);
    byId('empty').hidden = lines.length > 0;
    byId('full').hidden = lines.length === 0;
    redraw(linesBox, ...lines.map(row));
    byId('subtotal').textContent = usd(subtotal);
    byId('shipping-note').textContent = hasFreeShipping(subtotal)
      ? 'You have free regular shipping'
      : `Spend more than $${FREE_SHIPPING_ABOVE_CENTS / 100} for free regular shipping`;
    byId('shipping-bar').style.width = `${Math.min(100, (subtotal / FREE_SHIPPING_ABOVE_CENTS) * 100)}%`;
  };

  button.addEventListener('click', async () => {
    problem.textContent = '';
    if (!endpoint) {
      problem.textContent = "Checkout isn't open yet. Please check back soon.";
      return;
    }
    button.disabled = true;
    try {
      location.assign(await startCheckout(endpoint, lines));
    } catch (err) {
      console.error(err);
      problem.textContent =
        err instanceof CheckoutError ? err.message : "We couldn't start checkout. Please try again.";
      button.disabled = false;
    }
  });
  // Coming back from Stripe can restore this page exactly as it was left.
  window.addEventListener('pageshow', () => {
    button.disabled = false;
  });

  onBasketChange(draw);
  draw();
}

if (itemCount(readBasket()) === 0) byId('empty').hidden = false;
loadCatalog()
  .then(start)
  .catch((err: unknown) => {
    console.error(err);
    notice.textContent = "We couldn't load your basket. Please reload the page.";
  });
