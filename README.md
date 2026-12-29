> [!CAUTION]
> **Not reviewed by a scholar yet.** Taharri's calculation rules and fiqh assumptions have not been independently checked by a qualified scholar. Use the results as a starting point, and ask a scholar about your situation before acting on them.

<p align="center">
  <img src="src/assets/identity/blossom.svg" alt="Taharri (تحرّي)" width="76">
</p>
<h1 align="center">Taharri</h1>

<p align="center">
  Work out missed Zakat year by year, even when old bank statements are missing.
</p>

<p align="center">
  <a href="https://waelbenazzeddine.github.io/taharri/">Open the hosted preview</a>
</p>

## Why Taharri?

In Islam, Zakat is an annual obligation on Muslims whose qualifying wealth stays above a minimum threshold (nisab) for a full lunar year (hawl), typically at 2.5% on cash and savings.

Working out this year's Zakat is simple when you have your current balances in front of you. Catching up on several missed years is harder: old statements go missing, dates blur together, and you may not recall exact balances or past payments. Taharri lets you enter what you know, mark what you are estimating, and see how missing details change the final number.

## The method

- Estimate missed Zakat year by year from exact dates, rough years, balance ranges, or reported financial events.
- Automatic daily historical Nisab for `EUR`, `USD`, `GBP`, `CAD`, and `CHF`, plus native support for any other 3-letter ISO currency (`MAD`, `DZD`, `TND`, `SAR`, `AED`, `EGP`, `TRY`, `MYR`, `IDR`, `INR`, `PKR`, `XOF`, etc.) using local gold or silver prices per gram.
- Compare lunar schedules (with optional ±2-day Hijri moon-sighting offset), payment-allocation scenarios, and explicit younger-savings (_mal mustafad_) rules, then rank which missing details change the estimate most.
- Compute every amount with exact `bigint` fixed-point arithmetic and outward-rounded intervals, running 100% locally in your browser with zero network calls (`connect-src 'none'`).

## Development

Requires Node.js 22.13 or newer (and Python 3.11+ for optional market-snapshot tooling).

```sh
npm ci
npm run dev
```

Two production build targets are supported:

- `npm run build` produces the standalone offline single-file HTML in `dist/index.html` (CSP SHA-256 sealed, zero external requests, works directly from `file://`).
- `npm run build:web` produces the code-split web bundle in `dist-web/` with on-demand locale and FX chunks (also sealed with `connect-src 'none'`) and copies `dist/index.html` to `dist-web/taharri-offline.html` for one-click offline download.

## Documentation

- [Technical user guide](docs/USER_GUIDE.md)
- [Calculation methods and exact arithmetic](docs/MATHEMATICS.md)
- [Fiqh sources and implemented assumptions](docs/FIQH.md)
- [Questions awaiting scholarly review](docs/SCHOLARLY_REVIEW.md)
- [Limitations](docs/LIMITATIONS.md) and [historical data sources](data/SOURCES.md)
- [Architecture](docs/ARCHITECTURE.md), [performance](docs/PERFORMANCE.md), [verification](docs/V3-VERIFICATION.md), and [design](DESIGN.md)
- [Security policy](SECURITY.md), [contributing](CONTRIBUTING.md), and [changelog](CHANGELOG.md)
