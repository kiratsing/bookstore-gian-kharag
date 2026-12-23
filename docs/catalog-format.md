# Catalog format

The sync Lambda writes `/data/catalog.json` and the storefront reads it. `site/sample-data/catalog.json` is a working example, and `site/src/lib/catalog.ts` is the code that reads it.

## Sheet columns

| Column | Who fills it | Notes |
|---|---|---|
| ID | Sync | Permanent, for example `GK-0001`. Written once and never reused or edited, because baskets and orders refer to it. |
| ISBN | Manager | Leave blank for books without one. |
| Title | Sync from the ISBN, or manager | Required when there is no ISBN. |
| Author | Sync from the ISBN, or manager | |
| Price | Manager | US dollars. |
| Qty | Manager | Whole number, 0 or more. |
| Category | Manager | Becomes a filter on the shop page, in the order it first appears. |
| Language | Manager | Shown on the book page. |
| Description | Sync from the ISBN, or manager | |
| Cover | Sync from the ISBN, or manager | A blank cover gets a drawn one with the title on it. |
| Featured | Manager | Tick one book for the banner. If it's sold out, the first book in stock is used. |

If the manager types in a cell the sync would fill, the manager's text wins.

## catalog.json

```json
{
  "version": 1,
  "updatedAt": "2026-12-23T00:00:00Z",
  "books": [
    {
      "id": "GK-0001",
      "isbn": null,
      "title": "The Five Rivers",
      "author": "Amrita Sandhu",
      "priceCents": 2400,
      "qty": 6,
      "category": "History",
      "language": "English",
      "description": "A journey along the rivers of Punjab.",
      "cover": null,
      "featured": true
    }
  ]
}
```

- `id`, `title`, `priceCents` and `qty` are required. The site skips a row where one is missing or wrong, and shows the rest.
- `priceCents` is a whole number above 0.
- `qty` is what can be sold now: stock minus reserved copies.
- `cover` is a path on this site, such as `/data/covers/GK-0001.jpg`. Keep covers under `/data/` so a site deploy leaves them alone.
- `placeholder` is optional and only used by the sample books, to pick a drawn cover.

## Checkout request

The basket sends `POST` to `PUBLIC_CHECKOUT_URL`:

```json
{ "items": [{ "id": "GK-0001", "qty": 2 }] }
```

- **Success:** `200` with `{ "url": "https://checkout.stripe.com/..." }`. The browser goes there.
- **Not enough stock:** `409`.
- The Lambda looks up price, stock and shipping itself. It must treat the request as untrusted.
- The Stripe success URL must be `/thank-you/?session_id={CHECKOUT_SESSION_ID}`, because `session_id` is what empties the basket. The cancel URL is `/basket/`.
- Regular shipping is free when the subtotal is above $49.00, not at $49.00. The same number is in `site/src/lib/basket.ts`, and the footer and shipping page mention it.
