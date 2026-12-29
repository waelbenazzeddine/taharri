# Verification

## Automated validation

Every change is validated by the reusable workflow (`.github/workflows/validate.yml`), invoked once per branch/PR (`checks.yml`) and once per push to `main` (`pages.yml`):

1. `npm audit` — zero known vulnerabilities (`zod` is the sole runtime dependency).
2. `npm run format:check`, `npm run lint`, and `npm run typecheck` — Prettier, ESLint, and strict TypeScript checks.
3. `npm run data:validate` and `npm run test:data` — SHA-256 content-hash integrity, monotonicity, gap checks, and 13 Python data pipeline tests.
4. `npm test` — 70 Vitest domain tests across 6 suites covering `bigint` outward-rounded interval arithmetic, ICU civil Hijri cross-checks, Hijri calendar offsets (`-2..+2` days), `validQuickYears` first-semester calendar boundaries, global ISO-4217 local currencies (`MAD`, `OMR`, etc.) with local metal prices and fail-closed separation from EUR metal datasets, all three younger-savings (_mal mustafad_) conventions plus deterministic sensitivity impact ranking across locales, English thousands formatting and Arabic date formatting, reconstruction and scenario sensitivity, legacy V1.0 and V2 save migration, hardened ZIP/XLSX parsing, `fast-check` property invariants, and static i18n integrity (zero inline `tr()` calls, zero dead locale keys, matching placeholders across EN/FR/AR).
5. `npm run build` and `npm run build:web` — standalone CSP-sealed offline file (`dist/index.html`) and code-split CSP-sealed web bundle (`dist-web/`) with lazy-loaded locales, market snapshots, and file parsers (`metal-files`, `fx-files`) plus a Zod-free Web Worker (`src/currency.ts`).
6. `npm run test:e2e` — Playwright end-to-end suite executed on **Chromium**, **Firefox**, and **WebKit** covering:
   - Annual estimation, known due dates, Hawl interruptions, CBAR XML import, and version-pinned ECB snapshot restoration.
   - Global local currency flows (`MAD` end-to-end with local gold price per gram, custom 3-letter ISO code `OMR`), explicit _mal mustafad_ rule switching (`review`, `mature-only`, `include-in-hawl`), sensitivity impact quantification, and Hijri calendar offset control.
   - Integrated onboarding strip (`How it works`) and contextual Quick Guide (`#guide-control`, `Escape` dismissal), inline Step 2 historical Nisab hints, streamlined 4-step onboarding (quick-start years, auto-opened savings input, one-click "No Zakat due", one-click no-payments shortcut, collapsible Nisab/market settings, direct Step 4 missing-date and local-price jumps), 2-decimal rounded proposals, and language switching directly on the Estimate step without worker races.
   - Tab-scoped `sessionStorage` draft persistence across reloads, inline non-blocking clear confirmation, and `Escape` dismissal for active editors.
   - Multi-viewport (`375`–`1440 px`), auto-scrolled LTR and RTL (`390 px`) mobile step bar bounds checks, light/dark theme, EN/FR/AR + RTL layouts, native `<input type="date">` pickers, keyboard navigation, reduced-motion / pause controls with `aria-pressed`, and print layout with persistent scholarly notice.
   - Both the offline standalone file (`dist/index.html` under `offline: true`) and the code-split web build (`dist-web/`, verifying deferred loading of market/locale chunks, strict CSP with zero console errors, and the downloadable `taharri-offline.html` link).
   - Optional World Bank Pink Sheet workbook import test when `ZAKAT_PINK_WORKBOOK` is provided.

## Open external reviews

Automated verification cannot substitute for external specialist review. The following remain open:

- Independent scholarly (_fiqh_) review of [SCHOLARLY_REVIEW.md](SCHOLARLY_REVIEW.md).
- Independent native Arabic/French linguistic review of financial and religious terminology.
- Independent manual screen-reader accessibility audit (NVDA, VoiceOver, JAWS).

[Design](../DESIGN.md) · [Financial sources](../data/SOURCES.md) · [Performance](PERFORMANCE.md)
