# Performance and bundle footprint

## Domain computation benchmarks

Measured with `npm run benchmark` on Windows x64, Node.js 24.16.0, against the committed snapshots of **7,166 ECB** business-day records (`1999-01-04` to `2026-12-28`) and **9,590 NBU** effective-date records (`2000-09-08` to `2026-12-29`). Measurements exclude browser rendering and worker startup; each case warms up before recording its median.

| Case                                                                      |    Median | Samples |
| ------------------------------------------------------------------------- | --------: | ------: |
| Reconstruct 5 years                                                       |   0.26 ms |       5 |
| Reconstruct 10 years                                                      |   0.35 ms |       5 |
| Reconstruct 20 years                                                      |   0.23 ms |       5 |
| Reconstruct 30 years                                                      |   0.59 ms |       5 |
| Date schedules over 30 years (366 candidate starts, 347 complete)         | 303.80 ms |       5 |
| Scenarios and 72 event uncertainties over 30 years (73 ranked dimensions) | 593.01 ms |       3 |
| Build indexes over both market datasets                                   |   1.39 ms |       5 |
| Cold index and lookup for one additional FX series (GBP)                  |   5.71 ms |       5 |
| GBP scenario comparison over 20 years                                     | 191.52 ms |       5 |

Calculations execute off the main thread in a persistent Web Worker (`src/worker-client.ts`) that caches indexed market datasets by content version across incremental recalculations. FX series are indexed lazily on first lookup via a `WeakMap` cache.

## Dual build footprint

Taharri builds two CSP-sealed artifacts (`connect-src 'none'` on both):

| Build target                                                       | Purpose                                                                                                                                                     |                                      Initial load (English) |                                                                                                                                                                                                                                                                                   Full footprint |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------: | -----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| **Web build (`npm run build:web` → `dist-web/`)**                  | Hosted on GitHub Pages; lazy-loads locales, fonts, file parsers, worker, and market snapshots on demand (`index.html` is `3.5 kB` with inlined SVG favicon) | `~303 kB` JS/CSS/HTML (`~91 kB` gzip) + `98 kB` Latin WOFF2 | Deferred chunks: `nbu-metals` (`127 kB` gz), `ecb-usd` (`35 kB` gz), `ecb-gbp/cad/chf` (`33–35 kB` gz each), `fr`/`ar` locales (`18–20 kB` gz each), `metal-files` (`3.3 kB` gz), `fx-files` (`1.2 kB` gz), Arabic WOFF2 (`89 kB`), Worker (`14 kB` gz; isolated from Zod via `src/currency.ts`) |
| **Standalone offline build (`npm run build` → `dist/index.html`)** | Self-contained HTML file usable offline from `file://` (also published at `taharri-offline.html`)                                                           |                                  `2,295 kB` (`660 kB` gzip) |                                                                                                                                                                                Single sealed HTML containing all 3 locales, all 5 market snapshots, all 5 WOFF2 fonts, and an inline Blob worker |
