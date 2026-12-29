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

1. **Period:** Choose one calculation currency (`EUR`, `USD`, `GBP`, `CAD`, or `CHF`), then enter when savings first reached Nisab (exact Gregorian or civil Hijri date, month, year, or date range). An optional preferred date replaces the working midpoint. Choose _known due dates_ if you already know each obligation date. You can also click **Try an example** on the home card to inspect a realistic multi-year walkthrough immediately.
2. **Savings:** Enter known savings and any drops below Nisab with recovery dates. Open **Reconstruct missing balances** to add remembered balances, periodic savings, major financial events, or period ranges, then accept, edit, or leave proposals unknown. When entering younger independent savings (_mal mustafad_), choose the applicable rule (**Exclude ambiguous dates for review** by default, **Test Nisab on matured savings only**, or **Include younger additions in the active Hawl**).
3. **Payments & Nisab:** Record confirmed and possible Zakat payments separately from voluntary charity. Select the Nisab benchmark (`lower`, `gold`, or `silver`), adjust the younger-savings rule if needed, review the active currency's ECB/NBU coverage, or load a local CBAR XML / World Bank XLSX / custom manual quote.
4. **Estimate:** Review the date-by-date audit table, compare scenarios (_Confirmed_, _Central_, _Lower_, _Higher_, and _Custom_), and inspect the sensitivity ranking to see which missing details affect the estimate most. Use **Print report** or **Export save** to keep a private copy.

Annual estimates support `EUR`, `USD`, `GBP`, `CAD`, and `CHF` where historical valuation is available. Start a new session to change currency after amounts are entered. `SAR`, `AED`, and `MAD` have no validated bundled series. [Fiqh](FIQH.md) · [Mathematics](MATHEMATICS.md) · [Limitations](LIMITATIONS.md) · [Coverage](../data/SOURCES.md)

## Privacy and reproducibility

Financial inputs live only in browser memory. Language, theme, and motion pause are the only preferences stored in `localStorage`. **Clear session** erases all live financial records. Downloaded JSON saves and printed reports remain entirely under your control.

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
npx playwright install chromium firefox
npm run test:e2e
npm run benchmark
```

Stage validated public observations with `python -m scripts.refresh_market --out market-candidate`. The optional World Bank workbook browser test reads its file path from `ZAKAT_PINK_WORKBOOK`. [Market update workflow](../data/SOURCES.md) · [Performance](PERFORMANCE.md)
