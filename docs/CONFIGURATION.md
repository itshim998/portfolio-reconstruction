# Configuration and release checklist

Updated 6 December 2026. The original Pages assumption is superseded by verified account state and the tested Workers adapter.

## Actual hosting

`sounakpoddar.com` and `www.sounakpoddar.com` belong to the existing **Workers Static Assets** application `sounakpoddar`, in account `3d1ac15bdcb256e7d4148e169a23bd86`. There are no Pages projects in this account. Workers Builds connects to `psounak/portfolio`, with `main` as production.

Root `wrangler.jsonc` preserves the Worker name and compatibility date, `2026-10-06`. It adds `worker/site.js`, routing `/api/enquiry-config` and `/api/enquiry` to the existing validated handlers. Unknown API paths return uncached JSON 404 responses. Documents and assets use the `ASSETS` binding and native static routing. `/services` redirects to `/services/`; missing pages use `404.html`. `_headers` is compiled with inline structured-data hashes.

Workers Builds installs locked dependencies using `npm ci`. Production runs `npx wrangler deploy --env=''`; the existing nonproduction trigger runs `npx wrangler versions upload --env=''`. Wrangler's custom build runs `npm run build`. Node 22 or newer is required. Only allowlisted documents and assets are published from `dist`; source, tests, credentials and documentation stay outside it.

PR #1's assets-only configuration was reviewed and is **not merged**. Its `assets.directory: "."` would expose repository files and does not provide the enquiry adapter. PR #2 contains the complete configuration for the existing hosting mode. `wrangler.example.jsonc` and Pages handlers remain alternative adapter references, not active deployment configuration.

## Dedicated resources

- Resend domain `sounakpoddar.com`: sending and receiving verified. Issued DKIM, return-path MX/SPF, Forge CNAME and receiving MX were added as DNS-only records. No existing mail records were present or replaced. DMARC starts at `p=none`.
- `contact@sounakpoddar.com`: a real Resend inbox. View and reply through Resend's inbox interface.
- Sender `enquiries@sounakpoddar.com`: separate production and preview API keys, sending-only and restricted to this domain. Tracking is disabled.
- Production guard `portfolio-enquiry-guard`: SQLite Durable Object `EnquiryGuard`, migration `v1` applied once. Preview uses `portfolio-enquiry-guard-preview`. Neither exposes workers.dev or preview endpoints.
- Separate managed Turnstile widgets authorise production and the exact isolated preview hostname. Verification checks the matching hostname and action `portfolio-enquiry`.

The guard stores keyed fingerprints, UUIDs, timestamps and delivery status, expiring records after 24 hours. It stores no raw addresses, IPs or enquiry text. Infrastructure failures fail closed. No subscription upgrade, paid add-on or product credential reuse was performed.

## Environment contract

| Name | Kind | Configuration |
| --- | --- | --- |
| `SITE_ORIGIN` | Variable | `https://sounakpoddar.com`; independent exact origin in preview |
| `ENQUIRY_FROM_EMAIL` | Variable | `enquiries@sounakpoddar.com` |
| `ENQUIRY_TO_EMAIL` | Variable | `contact@sounakpoddar.com` |
| `TURNSTILE_SITE_KEY` | Public variable | Environment-specific key in Wrangler configuration |
| `RESEND_API_KEY` | Secret | Installed separately on production and preview |
| `TURNSTILE_SECRET_KEY` | Secret | Matching private key for each environment |
| `ENQUIRY_HASH_SECRET` | Secret | Independent random 32-byte value per environment; stable through retry retention |
| `ENQUIRY_GUARD` | Durable Object binding | Environment-specific guard Worker |
| `ASSETS` | Static Assets binding | Built `dist` content only |

Production secrets are installed in the existing Worker. Public variables and cross-script binding are declared in active configuration and applied with application deployment. No verification bypass or fake success exists.

## Preview and live verification

The owner explicitly approved `https://sounakpoddar-preview.psounak123.workers.dev` as a public preview. Assets carry `X-Robots-Tag: noindex, nofollow`. Preview has separate widget, sending key, hash secret and guard storage; only the intended owner mailbox receives synthetic tests.

On 6 December, the real preview form and widget submitted a controlled enquiry. The browser showed provider acceptance, Resend reported delivery, and the recipient inbox contained the expected text, HTML and `Reply-To: portfolio-demo@example.org`. A deliberately invalid preview-only sending key produced a visible error and retained the fields. Restoring the key allowed retry; a second message arrived. Production credentials were never changed for this failure test.

Merge and deployment are separate events. After merging, verify production documents, headers, API configuration and an authorised synthetic submission. Local mocks and preview success alone do not prove production delivery.

## Checks and maintenance

```sh
npm ci
npm run build
npm test
npm run test:runtime
CHROME_PATH=/tmp/chromium npm run test:browser
npm run dev
```

The runtime suite bundles the actual Workers entrypoint and exercises static routing, CSP, custom 404, API dispatch, real SQLite state, replay and rate limiting. Only outbound verification/mail calls are mocked there. The browser suite independently covers responsive and failure behaviour. `npm run dev` is local and does not deploy.

For an authorised guard update, run `npx wrangler deploy --config worker/wrangler.jsonc --env=''`; use `--env=preview` for preview. Inspect the deployed migration tag before changing migrations. Retain the `v1` entry; do not recreate namespaces.

Rotate secrets through secure provider/Cloudflare workflows. Never place credentials in command arguments, source, public assets, screenshots or PR text. Keep production bindings out of other preview environments.

## References

- https://developers.cloudflare.com/workers/static-assets/routing/worker-script/
- https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/
- https://developers.cloudflare.com/durable-objects/platform/pricing/
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- https://resend.com/docs/api-reference/emails/send-email
- https://resend.com/docs/dashboard/emails/idempotency-keys
