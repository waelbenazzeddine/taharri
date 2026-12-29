# Architecture

The browser workflow uses typed DOM construction (`src/dom.ts`) rather than HTML interpolation. `src/schema.ts` defines the strict version-2 save format. `src/storage.ts` manages session initialization, 4 MB import guards, and transparent normalization of legacy V1.0 saves and retired V2 advanced-mode saves into the unified annual model.

## Domain modules

- `src/quantity.ts`: Exact fixed-point `bigint` arithmetic (`SCALE = 10^8`, `COST_SCALE = 40n * SCALE`) and outward-rounded interval operations.
- `src/calendar.ts` & `src/approximate-date.ts`: Tabular civil Hijri calendar conversion, leap-day anniversary anchoring, and date-window parsing (`YYYY`, `YYYY-MM`, Gregorian ranges, and `AH YYYY-MM-DD`).
- `src/market.ts`: Historical Nisab evaluation, lazy `WeakMap`-cached FX rate lookups, weekend/closure reference lookup, and manual quote overrides.
- `src/payments.ts`: Confirmed payment credit capping (`min(assessed, paid * 40)`) and bounded USD-to-EUR outward-rounded conversion.
- `src/annual.ts`: Schedule generation, Hawl interruption handling, explicit younger-savings (_mal mustafad_) conventions (`review`, `mature-only`, `include-in-hawl`), and row-by-row assessment.
- `src/reconstruction.ts`: Balance proposal engine (`none`, `linear`, `stable`, `events`, `flows`) checked against period limits and user reviews.
- `src/scenarios.ts`: Scenario comparison (`confirmed`, `central`, `lower`, `higher`, `custom`), hypothetical payment allocation, and single-dimension sensitivity ranking.

## UI and worker architecture

- `src/app.ts`: Top-level coordinator managing session state, `sessionStorage` tab-draft persistence, inline clear confirmation, `Escape` dismissal, explicit typed calculation state (`idle` | `running` | `ready` | `error`), language switching with form-draft preservation, and file import/export.
- `src/header-ui.ts` & `src/guide-ui.ts`: Masthead, utility bar (language, quick guide toggle, theme, motion controls), editorial hero/interior headers, Step 1 onboarding overview strip, and non-blocking in-page contextual quick guide.
- `src/annual-ui.ts`, `src/period-ui.ts`, `src/savings-ui.ts`, `src/payments-ui.ts`, `src/annual-report-ui.ts`, `src/reconstruction-ui.ts`, & `src/scenarios-ui.ts`: Modular four-step annual workflow (Period with calendar-safe quick-pick years, ±2-day Hijri offset, Nisab selector, and global ISO-4217 currency selection; Savings with inline historical Nisab hints, auto-advance, and 1-click zero-Zakat action; Payments with single-CTA fast path; Estimate with direct missing-balance and missing-local-price jumps), audit report renderer, balance estimation assistant, scenario table, and sensitivity report.
- `src/market-panel.ts`, `src/records-ui.ts`, & `src/editors.ts`: Collapsible Nisab and younger-savings policy controls, active-currency FX freshness reporting, quick local gold/silver price form for non-bundled currencies, lazy-loaded XLSX/XML/FX file parsers, and paginated payment/price record editors.
- `src/scholarly-notice.ts`: Permanent in-app and print scholarly disclaimer.
- `src/worker-client.ts` & `src/calculation-worker.ts`: Persistent Web Worker that caches market snapshots by content version across recalculations so only the session model is reposted on incremental changes. The calculation worker resolves diagnostics in the request language while keeping saved data canonical.

## Internationalization

`src/locales/en.ts`, `src/locales/fr.ts`, and `src/locales/ar.ts` provide the single unified translation catalog (verified statically for identical interpolation placeholders, zero dead keys, and zero inline `tr()` calls). `src/i18n.ts` handles locale selection, digit/decimal normalization, localized formatting, and RTL isolation. Exact date fields use native `<input type="date">` controls across all three languages while approximate date-window fields accept flexible text input (including Arabic-Indic digits).

## Data pipeline and dual build targets

`prepare_data.py` (ECB `USD`, `GBP`, `CAD`, `CHF`) and `scripts/nbu_metals.py` (NBU daily gold/silver) retrieve public data over verified HTTPS and validate content hashes fail-closed against silent historical revisions. `scripts/refresh_market.py` stages all five snapshots atomically before opening a dedicated review pull request. `src/metal-files.ts` and `src/fx-files.ts` validate locally imported XLSX/XML/JSON snapshots (with ZIP bounds checks, decompression caps, XXE guards, and pure-`bigint` decimal normalization).

Two Vite build configurations share the same source tree via three swappable adapters (`locale-store`, `dataset-store`, `worker-factory`):

- **Offline standalone build (`vite.config.ts` + `scripts/seal.mjs` → `dist/index.html`):** Inlines CSS, JS, fonts, all three locales, all five market snapshots, and an inline Blob worker into one file sealed with SHA-256 CSP hashes and `connect-src 'none'`.
- **Code-split web build (`vite.web.config.ts` + `scripts/seal-web.mjs` → `dist-web/`):** Uses a build-time virtual metadata module (`virtual:market-meta`) so initial page load downloads only the active locale and core UI, deferring `nbu-metals`, `ecb-usd`, secondary FX (`GBP`/`CAD`/`CHF`), unused locales, and non-Latin fonts until needed. Sealed with `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; worker-src 'self' blob:`, alongside a downloadable copy of `taharri-offline.html`.

[Calculation methods](MATHEMATICS.md) · [Limitations](LIMITATIONS.md) · [Performance](PERFORMANCE.md)
