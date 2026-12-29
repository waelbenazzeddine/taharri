# Changelog

All notable changes to Taharri are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Pure-CSS rotating disclosure chevrons (`::before`) on all collapsible `<details>` sections across LTR and RTL layouts, respecting `prefers-reduced-motion`.
- Global ISO-4217 currency support beyond `EUR`, `USD`, `GBP`, `CAD`, and `CHF`: grouped regional presets (`MAD`, `DZD`, `TND`, `SAR`, `AED`, `EGP`, `QAR`, `KWD`, `JOD`, `TRY`, `MYR`, `IDR`, `INR`, `PKR`, `BDT`, `XOF`, `XAF`, `NGN`, `AUD`, `SGD`) plus any custom 3-letter ISO code, localized via cached `Intl.DisplayNames`, paired with a local gold/silver price-per-gram entry form and fail-closed separation from EUR metal datasets.
- Integrated onboarding and quick guide (`src/guide-ui.ts`): a Step 1 four-step overview strip (hidden once started) and a non-blocking in-page Quick Guide toggle (`?` in the top bar, closable with `Escape`) with step-specific coaching tips and plain-language definitions of Nisab, Hawl, missing statements, currencies, and privacy.
- Inline historical Nisab reference hint inside the open Step 2 savings editor, sage completion pills on filled Step 2 rows, highlighted main scenario row in Step 4, and optional Nisab standard selector in Step 1's More options disclosure.
- Tab-scoped `sessionStorage` draft persistence (`taharri-session-draft-v2`) surviving page reloads and mobile app switches while auto-clearing on tab close or Start over.
- Accessible inline two-step confirmation replacing blocking `window.confirm()` on Start over, plus global `Escape` key dismissal for active editors and confirmation bars.
- Direct one-click "Add balance" / "Enter balance for {date}" jump from Step 4 missing-date rows straight to Step 2 with the target date focused, and a one-click "No Zakat due" button inside the Step 2 balance editor.
- Localized currency labels (`EUR — Euro`, `GBP — Pound sterling`, etc.) in the Step 1 currency selector.

### Changed

- Modularized `src/annual-ui.ts` into `src/period-ui.ts`, `src/savings-ui.ts`, `src/payments-ui.ts`, and shared `src/annual-input.ts`, and split `src/assistant-ui.ts` into `src/reconstruction-ui.ts` and `src/scenarios-ui.ts`.
- Lazy-loaded `src/metal-files.ts` and `src/fx-files.ts` on file upload, deferring spreadsheet/XML/FX parsers out of the initial web bundle (`dist-web/`), and cached `Intl.DateTimeFormat` and `Intl.PluralRules` instances in `src/i18n.ts`.
- Compacted the scholarly-review banner into a one-line bar on Steps 2 and 3 while keeping the full notice on Step 1, Step 4, and print output.
- Refined Step 3 to expose a single primary action when no payments are recorded, collapsing the payment form and hiding the empty ledger until a payment exists; hid the redundant sidebar on Step 4.
- Completed second-pass EN/FR/AR copy humanization and fixed semantic copy drifts (restoring _zakat manquée_ / _الزكاة الفائتة_, option counts, and domain caveats).

### Fixed

- Fixed RTL mobile step-bar horizontal padding and added a `ResizeObserver` so the active step pill (`4 Estimate` / `٤ التقدير`) stays clear of the edge fade mask at `390 px` width.
- Guarded quick-pick start years (`validQuickYears`) so every year chip yields at least one completed lunar year on or before the review cutoff, including during the first half of a calendar year.
- Restored English thousands grouping in `money()`/`localDecimal()`, localized ISO dates inside interpolated strings and market quote provenance, and made sensitivity tie-breaking deterministic across locales.

## [3.1.0] - 2026-12-29

### Added

- Explicit younger-savings (_mal mustafad_) rule selector (`review`, `mature-only`, `include-in-hawl`), excluding ambiguous dates (`wealth >= nisab` while `wealth - recent < nisab`) from the automatic total by default and quantifying rule sensitivity in _Which details are worth checking?_.
- Optional tabular Hijri calendar offset control (`−2` to `+2` days) on the Period step to align estimates with local moon-sighting conventions.
- Dual CSP-sealed build targets (`connect-src 'none'` on both): code-split web bundle (`npm run build:web` → `dist-web/`) with lazy-loaded locales, fonts, and FX/metal snapshots alongside the standalone offline HTML (`npm run build` → `dist/index.html`, published as `taharri-offline.html`).
- Multi-engine Playwright end-to-end coverage across Chromium, Firefox, and WebKit, plus a static locale-integrity test enforcing zero inline `tr()` calls and zero dead translation keys.
- `SECURITY.md`, `CONTRIBUTING.md`, and `CHANGELOG.md`.

### Changed

- Retired the legacy EUR-only Advanced mode (`engine.ts`, `evidence.ts`, `results.ts`, `csv.ts`, `scripts/cbar_quotes.py`) in favor of one unified multi-currency annual reconstruction workflow.
- Modularized UI orchestration into `src/header-ui.ts`, `src/records-ui.ts`, `src/market-panel.ts`, and `src/annual-report-ui.ts`.
- Restored native `<input type="date">` pickers for exact date fields across English, French, and Arabic.
- Streamlined the 4-step user journey for first-time users: quick-pick start years, collapsed advanced date/payment/market options, auto-opened savings amount entry advancing across unfilled dates, one-click no-payments shortcut to the estimate, and actionable Estimate empty states.
- Humanized interface copy across English, French, and Arabic and removed the built-in "Try an example" button (`src/example-case.ts`).
- Localized sensitivity event types and market provider labels, and rounded reconstructed proposal headings to two decimal places.
- Deduplicated GitHub Actions validation into a single reusable workflow (`.github/workflows/validate.yml`).

### Fixed

- Eliminated the Worker/UI race condition on language switch over the Estimate step via an explicit typed `CalcState` machine.
- Fixed Firefox CSP console errors by enabling Zod `jitless: true` and inlining the SVG favicon statically into `<head>`.
- Auto-scrolled the mobile step navigation bar so the active pill (`4 Estimate`) remains fully visible at `390 px` width.
- Displayed active-currency ECB FX freshness (`GBP/EUR`, `CAD/EUR`, `CHF/EUR`) rather than defaulting to `USD/EUR`.
- Added `aria-pressed` state attributes to theme and motion toggle controls.

## [3.0.0] - 2026-12-29

### Added

- Capri-sun editorial rose-ivory/plum visual identity with local Playfair Display, DM Sans, and IBM Plex Sans Arabic WOFF2 fonts, botanical motifs, dark theme, and pauseable atmosphere animations.
- Permanent in-app and print scholarly-review notice, `beforeunload` unsaved-session guard, and one-click built-in example loader.
- English, French, and Arabic (RTL) localization and validated ECB historical FX series for GBP, CAD, and CHF alongside USD and NBU daily metals.
- Persistent version-cached Web Worker and hardened zero-dependency ZIP/XLSX parser.

## [2.2.0] - 2026-12-28

### Added

- Approximate date windows (`YYYY`, `YYYY-MM`, Gregorian ranges, `AH YYYY-MM-DD`), balance reconstruction (`linear`, `stable`, `events`, `flows`), scenario comparisons, hypothetical payment allocation, sensitivity ranking, and scheduled market-data refresh workflow.
