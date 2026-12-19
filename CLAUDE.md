# Non-profit bookstore site

Online store for a small non-profit book retailer. Hard deadline: **live by Dec 31, 2026**.
Owner/engineer: Kirat. Prefer direct, minimal-filler communication.

## Ownership (do not change)
- AWS: the non-profit's own account; Kirat has access via IAM Identity Center. Everything goes in **us-east-1**.
- Stripe, Google account, GitHub org, and the GoDaddy domain registration all belong to the non-profit.
- The non-profit has no email on its domain. All communication goes through their Gmail account.

## Decisions made
- **Catalog CMS:** a Google Sheet (100–1000 titles). The manager enters ISBN, price, qty, condition; the sync Lambda fills title, author, description and cover from Open Library / Google Books.
- **Frontend:** a static site (Astro) on S3 + CloudFront. It loads `/data/catalog.json` at runtime (cached for at most 5 min, so no invalidations). Search is client-side.
- **Sync:** an Apps Script "Publish" button, plus a scheduled poll, triggers the sync Lambda. The Lambda validates rows, writes catalog.json and covers to S3, upserts the DynamoDB `books` table, and writes errors to a "Sync Log" tab.
- **Stock:** DynamoDB is the source of truth for live stock. Each item stores `last_sheet_qty`; a sync overwrites stock only if the manager changed the sheet value since the last sync.
- **Checkout:** Stripe Checkout Sessions created by a Lambda with server-side `price_data`. Shipping address collection is on, with flat shipping options (e.g. Media Mail and Priority).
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
`books` (pk ISBN: price, qty_available, qty_reserved, last_sheet_qty), `orders`, `processed_events`

## Repo layout
- `infra/00-bootstrap.yaml`: OIDC provider, deploy role, budget
- `infra/10-dns.yaml`: Route 53 hosted zone (exports HostedZoneId, DomainName)
- `infra/20-site.yaml`: ACM cert, S3 (OAC), CloudFront, www→apex 301 + index.html rewrite, `/data/*` short-TTL behavior
- `infra/30-email.yaml`: SES identity, DKIM CNAMEs, DMARC p=none
- `README.md`: deploy runbook and the Google/Stripe/GitHub setup checklist

## Status (as of Dec 18)
- Done: Stripe account confirmed, Identity Center access, Google account available.
- Templates written but **not yet deployed or linted**. Run `cfn-lint infra/*.yaml` first.

## Next steps
1. Lint and deploy bootstrap + dns, record the GoDaddy DNS records, switch nameservers.
2. Deploy site + email, upload the coming-soon page, request SES production access.
3. Lock the sheet schema; build the sync Lambda (SAM) with ISBN enrichment.
4. Frontend: catalog, search, book page, cart (localStorage), policy pages.
5. Checkout Lambda, webhooks, Orders tab write-back, SES templates.
6. Hardening: alarms, DynamoDB PITR, edge-case tests (two buyers for the last copy, expired session, refund, bad row), runbooks.
7. Stripe live mode, a real $1 order end to end, walkthrough with the manager, launch.

## Open questions
- What does the current GoDaddy "redirect" do? It has to be rebuilt in CloudFront after the nameserver move.
- Final shipping rates, sales tax approach (Stripe Tax?), return policy.
