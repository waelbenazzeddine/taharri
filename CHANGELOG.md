# Changelog

All notable changes to Taharri are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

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
