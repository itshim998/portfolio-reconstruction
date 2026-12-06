# Baseline audit · 5 December 2026

**Historical baseline.** On 6 December the implementation was recovered from the verified fork `itshim998/portfolio-reconstruction`, published in upstream PR #2. Account inspection confirmed Workers Static Assets. The active adapter and current release evidence are in `CONFIGURATION.md` and `VALIDATION.md`. Observations below describe initial access, not current blockers. The unrelated `itshim998/portfolio` remains excluded; upstream git push remains disabled.

Upstream: https://github.com/psounak/portfolio

Starting main: `59eb6eab03f284b35bfc9098025ef9526dd26678`.

The repository contains only `index.html` (3,701 lines, CRLF). No build manifest, framework, Cloudflare configuration, CI, or repository instructions are present. Production responds through Cloudflare; its exact dashboard build settings are inaccessible. The implementation uses static documents and Pages Functions without a framework migration. Account-level hosting configuration must be confirmed before release.

The existing `itshim998/portfolio` is **not a fork**. It is excluded from this assignment. The connector exposes no fork creation operation; the CLI has no authenticated GitHub host and the browser is signed out. Consequently this checkout has only a read-only `upstream` remote, with its push URL disabled. Work is preserved on `codex/portfolio-freelance-reconstruction`; it must be transferred to a genuine fork before a cross-repository draft PR can be created.

## Retain and refine

- Near-black `#0a0a09`, warm text `#f2f0e9`, olive `#9da779`, the 72px architectural grid, Manrope and IBM Plex Mono.
- A spacious editorial hero, understated navigation, capability evidence, documented internships, theatre, reading, writing and visual design.
- Existing LinkedIn, British Council and Wattpad destinations; `#about` remains the Experience anchor to preserve incoming links.
- Skip navigation, visible focus, copy email, native document and anchor navigation.

## Replace and remove

- The split product/system project layouts, expandable notes, screenshot carousels, pointer tracking, associated image dialog, per-carousel keyboard handlers and observers.
- Old product branding and personal email in public content.
- CSS/JS hidden-by-default reveals and word splitting: core text should render without JavaScript, with no idle animation or scroll work.
- Remote core images and font requests where practical; use locally optimised assets.

No MutationObserver exists in the baseline. It does contain multiple IntersectionObservers, ResizeObservers, scroll and pointer handlers, animation timers and extensive repeated style overrides. Removing obsolete showcase mechanisms substantially reduces this runtime surface. No framework or animation library is needed.

## Design research applied

Human designer/developer discussions were read before implementation:

- https://www.reddit.com/r/webdesign/comments/1m2om61/ — repeated default palettes, card treatments and centred startup layouts obscure individuality.
- https://www.reddit.com/r/Frontend/comments/1u4konr/are_you_still_using_figma_or_letting_ai_design/ — component repetition does not substitute for a considered design.
- https://www.reddit.com/r/ClaudeAI/comments/1swf8hx/how_do_you_get_ai_to_generate_ui_that_actually/ — hierarchy and product context matter beyond clean component spacing.

These are qualitative discussions, not empirical research. Applied decisions: evolve the site's own Beyond imagery; keep full-width rectangular project compositions and product-specific crops; use typographic service rows instead of a grid of icon cards; preserve personal subject matter and approved factual copy. Avoid decorative gradients, glows, statistics and fabricated product interfaces.

Raw baseline screenshots and machine measurements belong in the separate review evidence package, not the production asset directory.
