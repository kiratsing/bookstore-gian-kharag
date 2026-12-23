# Bookstore infrastructure - foundation runbook

Everything deploys to **us-east-1** in the non-profit's AWS account.
CloudFront certificates must live there, and keeping one region keeps it simple.

| Stack | Template | When |
|---|---|---|
| `bookstore-bootstrap` | `infra/00-bootstrap.yaml` | Now |
| `bookstore-dns` | `infra/10-dns.yaml` | Now, before touching GoDaddy |
| `bookstore-site` | `infra/20-site.yaml` | After nameservers propagate |
| `bookstore-email` | `infra/30-email.yaml` | After nameservers propagate |

## 0. CLI access via Identity Center

```bash
aws configure sso --profile bookstore     # start URL + region from the Identity Center invite
aws sso login --profile bookstore
export AWS_PROFILE=bookstore AWS_REGION=us-east-1
aws sts get-caller-identity               # confirm you're in THEIR account
```

## 1. Bootstrap (OIDC deploy role + $25 budget)

```bash
aws cloudformation deploy \
  --stack-name bookstore-bootstrap \
  --template-file infra/00-bootstrap.yaml \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides GitHubOrg=<org> RepoName=<repo> AlertEmail=<their-gmail>
```

The budget sends a confirmation email to the Gmail. Click it.
Put the `DeployRoleArn` output into the GitHub repo as the variable `AWS_DEPLOY_ROLE_ARN`.

## 2. DNS: hosted zone, then move nameservers

```bash
aws cloudformation deploy --stack-name bookstore-dns \
  --template-file infra/10-dns.yaml --parameter-overrides DomainName=<domain>
aws cloudformation describe-stacks --stack-name bookstore-dns \
  --query "Stacks[0].Outputs" --output table
```

Before you change the nameservers at GoDaddy:

1. In GoDaddy DNS, screenshot or export **every** record.
2. Recreate anything worth keeping in Route 53, such as TXT verification records (Google, Stripe, etc.).
   - Skip NS and SOA.
   - Skip GoDaddy's parking/forwarding A records.
   - They have no email on the domain, so there should be no MX records. Confirm that.
3. Note what the GoDaddy "redirect" does. It **stops working** once the nameservers move and has to be rebuilt in CloudFront.

Then at GoDaddy, go to Domain → Nameservers → "I'll use my own nameservers" and enter the four from the `NameServers` output.

Check propagation:

```bash
dig +short NS <domain> @8.8.8.8     # should show awsdns-* servers
```

## 3. Site stack (cert + S3 + CloudFront + DNS aliases)

Run this only after `dig` shows the Route 53 nameservers. Otherwise ACM validation hangs.

```bash
aws cloudformation deploy --stack-name bookstore-site --template-file infra/20-site.yaml
```

The certificate takes 5–30 minutes and CloudFront about 5–10 more. Then upload a placeholder page:

```bash
BUCKET=$(aws cloudformation describe-stacks --stack-name bookstore-site \
  --query "Stacks[0].Outputs[?OutputKey=='SiteBucketName'].OutputValue" --output text)
echo '<h1>Coming soon</h1>' > index.html && cp index.html 404.html
aws s3 cp index.html s3://$BUCKET/ && aws s3 cp 404.html s3://$BUCKET/
curl -sI https://<domain> | head -1 && curl -sI https://www.<domain> | grep -i location
```

Design notes:

- **Bucket access:** the bucket is private, and only CloudFront can read it (through OAC).
- **Catalog freshness:** `/data/*` (where `catalog.json` goes) is cached for at most 5 minutes, so syncs never need an invalidation. Everything else uses the managed CachingOptimized policy. Hashed asset filenames handle cache busting.
- **Redirect and URLs:** a viewer-request function sends www to the apex with a 301 and rewrites `/books/123` to `/books/123/index.html`.

## 4. Email stack (SES + DKIM + DMARC)

```bash
aws cloudformation deploy --stack-name bookstore-email \
  --template-file infra/30-email.yaml --parameter-overrides DmarcReportEmail=<their-gmail>
```

- **Sending model:** send from `orders@<domain>` with `Reply-To: <their-gmail>`. Customer replies land in Gmail.
- **Why not send as the Gmail address:** SES can't send *as* a gmail.com address without failing DMARC, so those emails would go to spam.
- **Production access:** in the SES console go to Account dashboard → Request production access. **Do this today**, because approval is manual. Until then you can only send to verified addresses.

## Off-AWS setup checklist

### Google (as the non-profit's Google account)

- [ ] console.cloud.google.com → new project `bookstore-sync`
- [ ] Enable the **Google Sheets API**
- [ ] IAM → Service Accounts → create `sheet-sync`, then Keys → Add key → JSON
- [ ] Store the key in AWS, then **delete it from your machine**:
      `aws secretsmanager create-secret --name bookstore/google-sa --secret-string file://key.json`
- [ ] Create the catalog sheet and share it with the service account email as **Editor**. Editor is needed to write the Sync Log and Orders tabs.
- [ ] Optional, after launch: replace the JSON key with GCP Workload Identity Federation trusting the Lambda role, so there's no long-lived key.

### Stripe (as the non-profit's account)

- [ ] Have them invite **you** as a team member (Developer or Administrator role). Don't use their login.
- [ ] Settings → Business → public details: support email = their Gmail, plus the statement descriptor
- [ ] Settings → Emails: turn on successful-payment and refund receipts
- [ ] Stay in **test mode** until launch week. Create a restricted API key for the checkout Lambda later.

### GitHub

- [ ] Create the repo in an org the non-profit owns, and add yourself as admin
- [ ] Add the `AWS_DEPLOY_ROLE_ARN` repo variable from the bootstrap output

## Storefront (`site/`)

An Astro site in the Library design. It needs Node 22.23.4 or later.

```bash
cd site
npm install
npm run dev      # http://localhost:4321, with sample books
npm test
npm run check    # types
npm run build    # writes dist/
```

- **Books** come from `/data/catalog.json`. The format and sheet columns are in [docs/catalog-format.md](docs/catalog-format.md). The sample books are served by `npm run dev` only and are never part of a build.
- **Checkout** needs `PUBLIC_CHECKOUT_URL` at build time (see `site/.env.example`). Without it, the basket says checkout isn't open yet.
- **Deploying:** there's no workflow yet. Until the sync has written a catalog, a deployed site shows an error where the books go. When you upload `dist/` with `--delete`, add `--exclude "data/*"`, or it deletes the live catalog.
