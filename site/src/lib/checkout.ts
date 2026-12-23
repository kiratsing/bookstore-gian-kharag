import type { Line } from './basket.ts';

export class CheckoutError extends Error {}

/**
 * Asks the checkout Lambda for a Stripe Checkout Session and returns its URL.
 * Only ids and quantities are sent. The Lambda must look up prices, stock and
 * shipping itself, because anything from the browser can be edited.
 */
export async function startCheckout(endpoint: string, lines: Line[]): Promise<string> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: lines.map((l) => ({ id: l.book.id, qty: l.qty })) }),
  });
  if (res.status === 409) {
    throw new CheckoutError('Someone just bought one of these books. Reload to see what is left.');
  }
  if (!res.ok) throw new Error(`Checkout returned ${res.status}`);
  const { url } = (await res.json()) as { url?: unknown };
  if (typeof url !== 'string' || new URL(url).protocol !== 'https:') {
    throw new Error('Checkout returned no usable URL');
  }
  return url;
}
