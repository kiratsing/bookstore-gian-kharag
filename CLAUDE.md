# Non-profit bookstore site

Online store for a small non-profit book retailer. Hard deadline: **live by Dec 31, 2026**.
Owner/engineer: Kirat. Prefer direct, minimal-filler communication.

## Ownership (do not change)
- AWS: the non-profit's own account; Kirat has access via IAM Identity Center. Everything goes in **us-east-1**.
- Stripe, Google account, GitHub org, and the GoDaddy domain registration all belong to the non-profit.
- The non-profit has no email on its domain. All communication goes through their Gmail account.

## Decisions made
- **Catalog CMS:** a Google Sheet (100–1000 titles). The manager enters ISBN, price, qty and category; the sync Lambda fills title, author, description and cover from Open Library / Google Books. Some books have no ISBN, so every book has its own permanent ID. Titles are not sold in several conditions. Columns and `catalog.json` format: `docs/catalog-format.md`.
- **Frontend:** a static site (Astro) on S3 + CloudFront. It loads `/data/catalog.json` at runtime (cached for at most 5 min, so no invalidations). Search is client-side. Book pages are one shared page, `/book/?id=…`, so a book added in the sheet needs no rebuild.
- **Design:** the "Library" direction (forest green, cream, brass), in `site/src/styles/global.css`. Store name: Gian Kharag.
- **Sync:** an Apps Script "Publish" button, plus a scheduled poll, triggers the sync Lambda. The Lambda validates rows, writes catalog.json and covers to S3, upserts the DynamoDB `books` table, and writes errors to a "Sync Log" tab.
- **Stock:** DynamoDB is the source of truth for live stock. Each item stores `last_sheet_qty`; a sync overwrites stock only if the manager changed the sheet value since the last sync.
- **Checkout:** Stripe Checkout Sessions created by a Lambda with server-side `price_data`. Shipping address collection is on, with regular and expedited options. Regular is free on orders above $49. No returns.
  - At session creation, reserve stock with a conditional DynamoDB update.
  - Set `expires_at` to 30 minutes and release the reservation on `checkout.session.expired`.
- **Webhooks:**
  - Verify the Stripe signature.
  - Make processing idempotent on `event.id` (`processed_events` table), with a DLQ and an alarm.
  - On `checkout.session.completed`: write the order to DynamoDB, add a row to the sheet's **Orders** tab, and email the manager.
- **Fulfillment:** manual. The manager buys labels, sets Orders tab status to `Shipped` and adds tracking; the next sync emails the customer.
- **Email:** SES sending from `orders@<domain>` with Reply-To set to their Gmail. Never send *as* gmail.com.
- **Stripe nonprofit discount:** probably not applicable, since it requires 80%+ donation volume.
- **IaC:** CloudFormation/SAM, deployed by GitHub Actions through an OIDC role (`bookstore-github-deploy`), deploying only from `main`.

## DynamoDB tables (planned)
`books` (pk book ID: isbn, price, qty_available, qty_reserved, last_sheet_qty), `orders`, `processed_events`

## Repo layout
- `site/`: Astro storefront (`npm run dev` serves sample books)
- `docs/catalog-format.md`: sheet columns, `catalog.json` and the checkout request
- `infra/00-bootstrap.yaml`: OIDC provider, deploy role, budget
- `infra/10-dns.yaml`: Route 53 hosted zone (exports HostedZoneId, DomainName)
- `infra/20-site.yaml`: ACM cert, S3 (OAC), CloudFront, www→apex 301 + index.html rewrite, `/data/*` short-TTL behavior
- `infra/30-email.yaml`: SES identity, DKIM CNAMEs, DMARC p=none
- `README.md`: deploy runbook and the Google/Stripe/GitHub setup checklist

## Status (as of Dec 23)
- Done: Stripe account confirmed, Identity Center access, Google account available.
- Done, per Kirat: all `infra/` stacks deployed, nameservers switched, coming-soon page up, SES production access requested.
- Storefront built in `site/`, not deployed. It needs the sync and the checkout Lambda.

## Next steps
1. Create the sheet from `docs/catalog-format.md`; build the sync Lambda (SAM) with ISBN enrichment.
2. GitHub Actions deploy for `site/`. It must not touch `data/` in the bucket.
3. Privacy policy and terms pages.
4. Checkout Lambda, webhooks, Orders tab write-back, SES templates.
5. Hardening: alarms, DynamoDB PITR, edge-case tests (two buyers for the last copy, expired session, refund, bad row), runbooks.
6. Stripe live mode, a real $1 order end to end, walkthrough with the manager, launch.

## Open questions
- What does the current GoDaddy "redirect" do? It has to be rebuilt in CloudFront after the nameserver move.
- Final shipping rates.
- Sales tax: Stripe Tax is the plan. Does the non-profit have a California seller's permit?
