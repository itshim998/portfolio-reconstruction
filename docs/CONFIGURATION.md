# Configuration and release checklist

**Do not merge yet.** The Izar image, genuine fork workflow, production form configuration and mailbox receipt still require completion. No production settings were changed during this work.

## Hosting

The original repository has no Cloudflare configuration and only a static HTML document. Cloudflare is confirmed from the live response; the existing dashboard project name, deployment mode and build settings cannot be independently inspected with the available account access. This implementation targets **Cloudflare Pages**, using ordinary `index.html` and `services/index.html` routes and Pages Functions for `/api/*`.

Before merging, confirm that the existing project is Pages with Functions support. If it is Workers Static Assets or another setup, adapt and verify the Functions adapter first. Do not assume that a successful static upload enables the API.

For Pages, the intended build command is `npm ci && npm run build`, output directory `dist`, repository root `/`, Node 22 or later. Functions are discovered from the root `functions/` directory. The build uses an explicit static-file allowlist: source, tests, worker configuration, documentation and environment files must not be published. `_routes.json` runs Functions only on `/api/*`; normal page requests remain static. A real `404.html` avoids an accidental single-page fallback.

`wrangler.example.jsonc` is a reference, not an active production configuration. Confirm the dashboard settings before adopting it. Keep preview and production environment values separate. Do not publish a test Turnstile key or mock mail configuration.

## Dedicated enquiry infrastructure

The form uses a new, portfolio-specific Resend API key, a verified sender address and Turnstile. It does not reuse product credentials. No runtime JavaScript dependencies are added to the public pages.

A small **SQLite-backed Durable Object** provides transactional rate limiting and duplicate-request coordination across Cloudflare locations. Local memory and the per-location Cache API cannot provide that guarantee. It stores only keyed fingerprints, UUIDs, timestamps and delivery status; no raw address, enquiry text or email address. Records expire after 24 hours and are cleaned by alarms. This limited, expiring state is the reason for using storage; no CRM or enquiry database is introduced.

The owner must create the separate `portfolio-enquiry-guard` Worker from `worker/wrangler.jsonc`, then bind its `EnquiryGuard` namespace to the existing Pages project as **`ENQUIRY_GUARD`**. The Worker has no public application endpoint (`workers_dev` and preview URLs disabled); its default fetch handler returns 404. Nothing was deployed during this assignment.

Cloudflare supports SQLite-backed Durable Objects on its Free plan. Quota exhaustion must fail closed. Check the existing account plan and included quotas; do not upgrade to a paid plan as part of this work. Resend and Turnstile also need dedicated account configuration; choose their appropriate included/free service options rather than creating an unapproved paid subscription.

## Environment contract

| Name | Type | Required value / purpose |
| --- | --- | --- |
| `SITE_ORIGIN` | Variable | `https://sounakpoddar.com`, no trailing slash. Exact browser origin and Turnstile hostname checks. Set an exact isolated origin separately for a preview. |
| `RESEND_API_KEY` | Secret | New portfolio-only key permitted to send from the verified domain. |
| `ENQUIRY_FROM_EMAIL` | Variable | Verified plain sender mailbox, e.g. `enquiries@sounakpoddar.com`. Do not enter a display-name wrapper. |
| `ENQUIRY_TO_EMAIL` | Variable | `contact@sounakpoddar.com`. Use a controlled test recipient only in an isolated preview. |
| `ENQUIRY_HASH_SECRET` | Secret | Independently generated random value of at least 32 characters. Keep stable through the 24-hour retry window. Never publish it. |
| `TURNSTILE_SITE_KEY` | Variable | Portfolio widget public key. It is intentionally returned by `/api/enquiry-config`. |
| `TURNSTILE_SECRET_KEY` | Secret | Matching private verification key. |
| `ENQUIRY_GUARD` | Durable Object binding | Class `EnquiryGuard` in the separate `portfolio-enquiry-guard` Worker. |

Do not put secrets into repository files, build output, public JavaScript, PR text or screenshots. For local development, use an ignored `.dev.vars` only. There is no production bypass flag for verification, rate limiting or email sending.

## Mail and Turnstile checks before release

1. Provision and verify that `contact@sounakpoddar.com` can receive mail. A DNS-over-HTTPS check on 5 December 2026 returned no MX answer for the domain. DNS alone cannot confirm a mailbox, and no test email was sent.
2. Verify the sender domain with the email provider, using its exact account-issued DNS records. Configure SPF/DKIM and the domain's appropriate DMARC policy through the owner. No DNS records were changed here.
3. Create the portfolio's Turnstile widget with `sounakpoddar.com` authorised. Set the matching key pair. Verification must return hostname `sounakpoddar.com` and action `portfolio-enquiry`. Use separate preview keys and origins.
4. Configure the guard binding and all required environment values for the correct Pages environment. Redeploy only through the owner's authorised release process.
5. In an isolated preview with authorised credentials, submit a controlled enquiry. Verify the provider acceptance, the actual recipient mailbox, message formatting and direct Reply-To. Repeat with an intentional provider failure and confirm that the browser reports failure.
6. Record actual mailbox receipt before declaring the live pipeline operational. A successful provider API response means **accepted for delivery**, not inbox receipt. The UI uses that distinction.

## Local checks

```sh
npm ci
npm run build
npm test
npm run test:runtime
npx playwright install chromium
npm run test:browser
npx wrangler pages functions build --outdir ../functions-build
```

`CHROME_PATH` can select an already installed Chromium binary for `test:browser`. Browser evidence is written to `../review-evidence` or `REVIEW_DIR`. No production request or email is necessary for the automated suite. Local `wrangler pages dev dist` can exercise the Pages adapter; cross-script Durable Object testing additionally requires a local guard Worker binding. `npm run dev` intentionally does not deploy.

## References

- https://developers.cloudflare.com/pages/functions/bindings/
- https://developers.cloudflare.com/durable-objects/platform/pricing/
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- https://resend.com/docs/api-reference/emails/send-email
- https://resend.com/docs/dashboard/emails/idempotency-keys
