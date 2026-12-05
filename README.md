# Sounak Poddar · Portfolio and services

A static personal portfolio and a separate `/services/` page. HTML, CSS and small native JavaScript modules; no frontend framework or production npm dependency. Enquiries use Cloudflare Pages Functions, Turnstile, Resend and a small transactional abuse-prevention Worker.

**Release status: not ready for merge.** The approved Izar screenshot is pending authorised capture, a genuine GitHub fork/PR could not be created with the available tools, and production hosting, mail configuration and mailbox receipt need owner verification. No production deployment or merge was performed.

## Local use

```sh
npm ci
npm run build
npm run dev
```

Build output is `dist/`. A plain static server can preview both pages, but it cannot deliver enquiries. Without configuration, the form remains disabled and provides the email alternative. This is intentional; no frontend-only success path exists.

```sh
npm test
npm run test:runtime
npx playwright install chromium
npm run test:browser
```

The unit/security suite uses mocked external providers. `test:runtime` compiles the real Pages routes and exercises them with a SQLite Durable Object in local workerd, with external verification and mail responses isolated. Browser tests cover responsive layouts, page navigation, accessibility, form success/failure, no-JavaScript behaviour and idle stability. They write review evidence outside the public build. None of these checks sends a real email.

## Review documentation

- [Baseline and design decisions](docs/BASELINE.md)
- [Product verification and screenshot provenance](docs/PROJECT-VERIFICATION.md)
- [Production configuration checklist](docs/CONFIGURATION.md)
- [Validation results and limitations](docs/VALIDATION.md)

## Git handoff

Upstream is `https://github.com/psounak/portfolio`, production branch `main`. The existing `itshim998/portfolio` is unrelated and must not be reused. Work is on `codex/portfolio-freelance-reconstruction` in a local checkout with upstream pushes disabled.

The review package includes a Git bundle preserving the branch and meaningful commits, plus a binary-capable patch. A bundle can be cloned locally with:

```sh
git clone -b codex/portfolio-freelance-reconstruction portfolio-review.bundle portfolio-review
```

After a genuine fork is created under `itshim998` with a distinct available name, add that verified fork as `origin`. Fetch `psounak/portfolio:main` again and reconcile any intervening changes before pushing **only the feature branch to the fork**. Open a **draft** cross-repository PR targeting `psounak/portfolio:main`. Do not merge, enable auto-merge or deploy. The owner will perform the final release.

Do not copy product source, credentials, private commercial documents or reference checkouts into this repository.
