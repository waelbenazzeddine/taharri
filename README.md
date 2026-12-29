> [!CAUTION]
> **Not validated for religious use.** Taharri's calculation policy and fiqh assumptions have not been independently reviewed by a qualified scholar. Do not rely on its results to determine or discharge your zakat obligations. The project is shared for technical and scholarly review. Seek guidance from a qualified scholar regarding your circumstances.

<p align="center">
  <img src="src/assets/identity/blossom.svg" alt="Taharri — تحرّي" width="76">
</p>
<h1 align="center">Taharri</h1>

<p align="center">
  A local-first worksheet for reconstructing missed zakat from incomplete financial records.
</p>

<p align="center">
  <a href="https://waelbenazzeddine.github.io/taharri/">Open the hosted preview</a>
</p>

## Why Taharri?

In Islam, Zakat is an obligatory act of worship requiring Muslims with sufficient means to give a fixed share of their wealth to those in need each year. Zakat al-Maal applies to qualifying assets such as cash and savings—typically at a rate of 2.5%—under the rules of Islamic jurisprudence, including reaching a minimum threshold (nisab) and holding that wealth for a full lunar year (hawl).

Calculating zakat for the current year is straightforward when your finances are in front of you. Catching up on several missed years is much harder: old bank statements disappear, exact dates are forgotten, and you may no longer know what you held, when you crossed the threshold, or what you already paid. Taharri was built for that reality—separating confirmed records from assumptions instead of forcing you to guess exact numbers.

## The method

- Reconstruct historical monetary balances from dated observations, ranges, and reported financial events across EUR, USD, GBP, CAD, and CHF.
- Compare lunar schedules, payment-allocation scenarios, and explicit younger-savings (_mal mustafad_) conventions, and rank which missing details change the estimate most.
- Compute every amount with exact `bigint` fixed-point arithmetic and outward-rounded intervals, running 100% client-side with zero network data transmission (`connect-src 'none'`).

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
