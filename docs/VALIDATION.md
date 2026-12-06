# Validation

## Current release preparation · 6 December 2026

The four PR #2 preparation gates are resolved. This evidence supersedes the historical blockers below. Production still requires separate post-merge verification.

| Requirement | Current evidence |
| --- | --- |
| Genuine Izar image | Current authorised live session, fresh synthetic conversation, completed response and collapsed history. Two WebP variants integrated; desktop/mobile crop and contrast reviewed. |
| Hosting compatibility | Workers Static Assets confirmed, including existing application, domains and upstream GitHub build connection. Active Wrangler config and API adapter target that mode. PR #1 reviewed and left unmerged. |
| Dedicated infrastructure | Resend sending/receiving verified; five issued DNS records plus monitor-only DMARC; actual contact inbox; separate domain-restricted sending keys, managed widgets and SQLite guard Workers. Production secrets installed; active config applies public variables and binding on deployment. |
| Actual receipt | Real preview submission accepted, provider reported delivered, actual inbox content and Reply-To read and verified. Preview-only provider failure retained fields and showed error. Restored-key retry was accepted and received separately. |

Fresh checks:

- `npm test`: 70 passed, zero failures/skips.
- `npm run test:runtime`: compiled Workers entrypoint and native static assets; both documents, canonical Services redirect, CSP, custom 404, API JSON 404, method validation, real SQLite guard, acceptance, replay and rate limit passed. Outbound calls mocked only in this automated suite.
- Browser suite: 13 groups passed, all nine widths plus landscape; zero unexpected console errors or automated axe violations. Image failures, keyboard flow, no-JavaScript content and form failures/retries passed. Chromium 158 was supplied by the registered `@sparticuz/chromium` package; the system launcher points to a missing binary.
- Idle profile: zero mutations/layouts; approximately 1.97ms task duration over two seconds. No observed freeze.
- Owner-approved public preview: real security headers and noindex, real Turnstile, live sender/guard and actual receiving inbox exercised.

No new Lighthouse score is claimed: historical lab measurements predate this capture and adapter. Physical 120Hz/iOS, Firefox and WebKit remain unverified. No paid upgrade, unrelated repository change or Izar source modification occurred.

## Historical report · 5 December 2026

**Release recommendation: not ready for merge due to identified blockers.**

The implementation is reviewable and its independently executable checks pass. A current authenticated Izar screenshot, a genuine fork and draft PR, production Pages settings, email/Turnstile credentials and actual mailbox receipt remain unresolved. No merge, production deployment, production enquiry submission or remote Cloudflare configuration change occurred.

## Executed checks

| Check | Result |
| --- | --- |
| `npm run build` | Passed. Explicit static-file allowlist; ordinary `/` and `/services/` documents. |
| `npm test` | **70 passed, 0 failed, 0 skipped.** Field validation, malformed and oversized streams, control/header/HTML injection, origins, methods, honeypot, token mismatches, missing config, provider failures, concurrency, idempotence, rate limits and private state handling. |
| `npm run test:runtime` | Passed. Wrangler compilation followed by actual local workerd/Miniflare execution of the compiled Pages routes and SQLite-backed guard. Configuration, acceptance, replay and rate-limit behaviour confirmed. External verification and email responses isolated. No real message sent. |
| `CHROME_PATH=/tmp/chromium npm run test:browser` | **13 check groups passed**, including both pages at all nine required widths. No unexpected console errors or unhandled page errors. |
| axe-core WCAG 2.2 AA subset | **0 automated violations** at 390px and 1440px on both pages. Image/background contrast marked for manual judgement; automated scanning does not certify accessibility. |
| Production dependency audit | No production dependency vulnerability reported. All npm tools are development dependencies; public pages have no framework runtime. |
| Read-only product repository regression | All three public reference checkouts have clean tracked status. Private references were read through the connector only. |
| Final upstream fetch | `main` remains `59eb6eab03f284b35bfc9098025ef9526dd26678`; no reconciliation conflict. |

## Browser and visual evaluation

Chromium **158.0.8127.0** on Linux, headless, Node **24.22.3**. Viewports: **320, 375, 390, 430, 768, 1024, 1280, 1440 and 1920px**, plus an 844 × 390 landscape check. The installed Playwright browser download was unavailable through this environment; a Chromium binary distributed by the registered `@sparticuz/chromium` npm package was used. Firefox, WebKit and physical mobile hardware were **not tested**.

Captured and personally reviewed desktop/mobile heroes, every project composition, Capabilities, Experience, Beyond, Contact, the Services directory and work references, process, FAQ, enquiry form and mobile navigation. Full-page screenshots of both pages at 1440px and 390px are included separately. Review refinements strengthened the image overlay behind long descriptions, preserved HireHR branding in its mobile crop, added genuine cropped mobile variants for FieldLine and SentIQ Labs and increased form-field boundary contrast.

The projects remain one per row, full width, with copy bottom/left aligned. Izar is taller but its genuine image is still pending. Four genuine product backgrounds are complete; the flagship must not be described as visually finished. No login screen, generated product image or outdated Izar branding is used.

Functional checks cover native navigation, direct Services loading and refresh, browser history, service-specific preselection, mobile menu and Escape/focus, capability evidence and arrow keys, native FAQ, copy email, client validation, loading and duplicate submits, provider/network failures and retries, disabled/unconfigured form, reduced motion, missing images and no-JavaScript content/navigation. The form uses JavaScript for verification and submission, with a visible email alternative.

Keyboard focus, source order, touch targets and foreground readability were inspected. Screenshot overlay contrast still needs confirmation with the replacement Izar image. A production widget may have accessibility behaviour that the isolated test widget cannot reproduce; test that actual widget before release.

## Performance measurements

These are **local lab measurements**, not production Core Web Vitals. Lighthouse **13.7.0**, cold storage/cache resets, local HTTP static server, no extensions. Mobile uses Lighthouse's default simulated mobile network/CPU profile (412 × 823, device scale 1.75, RTT 150ms, throughput 1,638.4 Kbps and CPU multiplier 4); desktop uses 1440 × 1000, device scale 1, simulated RTT 40ms, throughput 10,240 Kbps and CPU multiplier 1. The production Turnstile widget was not configured; it loads only when the enquiry form approaches the viewport.

An initial set of three runs per page/profile produced median Performance **100** throughout. Homepage mobile ranged **97–100**: one run had **185ms TBT** and a 235ms task attributed to “Other”; the other two had zero TBT. No recurring observer loop or application freeze was observed. The separate final confirmation runs below each scored **100** for Performance, Accessibility, Best Practices and SEO.

| Page | Profile | Performance | LCP | CLS | TBT |
| --- | --- | --- | --- | --- | --- |
| Homepage | Desktop | 100 | 0.285s | 0.000156 | 0ms |
| Services | Desktop | 100 | 0.296s | 0.000114 | 0ms |
| Homepage | Mobile | 100 | 1.052s | 0.000000 | 0ms |
| Services | Mobile | 100 | 1.053s | 0.000005 | 0ms |

The final foreground overlay/crop changes affect lazy-loaded project assets below the initial viewport. The final confirmation measurements preceded the last two mobile image crop variants; those do not change the initial hero or runtime code. Raw JSON reports, settings and the repeated-run outlier are preserved in the evidence package. These results meet the requested lab targets but do not replace production/device testing.

CDP idle profiling after repeated scroll/resize interactions: **0 DOM mutations**, **0 layouts**, approximately **0.94ms main-thread task time over 2 seconds**. No persistent animation frame loop, MutationObserver or scroll handler exists in the shipped portfolio code. The only production observer lazily starts form verification and disconnects. Repeated page contexts and interactions produced no observed UI freeze. A real-device memory-leak soak was not performed.

## Mail status, kept separate

| State | Result |
| --- | --- |
| Form and backend implementation | Complete, with a fail-closed configuration contract. |
| Automated backend tests | Passed. |
| Local compiled runtime test | Passed with isolated outbound mocks. |
| Isolated real email delivery | **Not verified**; no dedicated provider credential available. |
| Production configuration | **Pending**. |
| Actual mailbox receipt | **Not verified**. DNS check returned no MX answer for the domain. |

Refer to `CONFIGURATION.md` for exact variables and owner actions. Provider acceptance, actual delivery and inbox receipt are distinct. The browser only acknowledges provider acceptance and never claims mailbox receipt.

## Release gates still open

1. Obtain a genuine, current, completed Izar interaction using an authorised session or a supported local demo. Replace the explicit pending state, record provenance and rerun visual/contrast checks.
2. Create a real fork under `itshim998` with a distinct available name. The existing `itshim998/portfolio` is unrelated. The connector has no fork operation; CLI and browser have no GitHub sign-in. No fork, push or PR was created. Use the preserved branch/bundle and fetch upstream again when the fork is available.
3. Confirm the actual Cloudflare project is Pages with Functions support and adopt the documented build output/settings. Configure the dedicated guard, mail and Turnstile settings without changing production outside the owner's authorised release process.
4. Provision and verify the recipient mailbox and sender domain, then exercise an isolated real delivery and confirm actual receipt before declaring the contact pipeline operational.
5. Verify real widget, production headers/routing and representative physical devices before the owner's final merge.
