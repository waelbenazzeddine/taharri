# Taharri: technical user guide

> [!CAUTION]
> Taharri's calculation policy has not been independently reviewed by a qualified scholar. This guide describes a technical worksheet, not a basis for establishing or discharging a religious obligation.

## Run locally

Requires Node.js 22.13 or newer. Python 3.11 or newer is used for the optional market-data tooling.

```sh
npm ci
npm run dev
```

Build and preview either target locally:

```sh
# Standalone offline single-file HTML (dist/index.html)
npm run build
npm run preview

# Code-split web bundle (dist-web/, includes taharri-offline.html)
npm run build:web
npm run preview:web
```

For offline use, open `dist/index.html` (or the downloaded `taharri-offline.html`) directly in a modern browser. It embeds all three locales, local WOFF2 fonts, the daily NBU gold/silver snapshot, and all four ECB FX snapshots with `connect-src 'none'`.

## Use the calculator

1. **Period:** Enter roughly when savings first reached Nisab (or pick a quick-start year) and choose your currency (`EUR`, `USD`, `GBP`, `CAD`, or `CHF`). Open **More date options** if you know your exact due dates, want a preferred start date, or need a ±2-day Hijri offset.
2. **Savings:** Enter your savings for each year (the first date opens ready for input and advances through unfilled dates as you save). Open **Can't remember a balance?** to estimate missing years from remembered balances, monthly savings, or events, or record any drops below Nisab. Under **More options**, record younger independent savings (_mal mustafad_) or mark a year as having no Zakat due.
3. **Payments & Nisab:** If you haven't paid Zakat for those years, use the one-click **No payments, see estimate** button. Otherwise add past payments and expand **Nisab & market prices** to switch gold/silver, change the _mal mustafad_ rule, or load local CBAR XML / World Bank XLSX / custom manual quotes.
4. **Estimate:** Review the year-by-year breakdown, compare scenarios (_Confirmed dates only_, _Main estimate_, _Lower_, _Higher_, and _Custom_), and check **What matters most to double-check**. Use **Print report** or **Export save** to keep a private copy.

Annual estimates support `EUR`, `USD`, `GBP`, `CAD`, and `CHF` where historical valuation is available. Start a new session to change currency after amounts are entered. `SAR`, `AED`, and `MAD` have no validated bundled series. [Fiqh](FIQH.md) · [Mathematics](MATHEMATICS.md) · [Limitations](LIMITATIONS.md) · [Coverage](../data/SOURCES.md)

## Privacy and reproducibility

Financial inputs live only in browser memory and the active tab's `sessionStorage` draft (surviving reloads and mobile app switches while clearing automatically when the tab closes). Language, theme, and motion pause are the only preferences stored in `localStorage`. **Start over** erases all live financial records and clears the tab draft immediately. Downloaded JSON saves and printed reports remain entirely under your control.

Taharri reads current V2 annual saves as well as legacy V1.0 and older V2 advanced-mode saves (emitting a localized migration notice if retired non-annual records were omitted). Keep the standalone offline HTML and any separately imported snapshots alongside archived saves for long-term reproducibility. [Architecture](ARCHITECTURE.md) · [Security](../SECURITY.md)

## Validate

```sh
npm run format:check
npm run lint
npm run typecheck
npm run data:validate
npm run test:data
npm test
npm audit
npm run build
npm run build:web
npx playwright install chromium firefox webkit
npm run test:e2e
npm run benchmark
```

Stage validated public observations with `python -m scripts.refresh_market --out market-candidate`. The optional World Bank workbook browser test reads its file path from `ZAKAT_PINK_WORKBOOK`. [Market update workflow](../data/SOURCES.md) · [Performance](PERFORMANCE.md)
