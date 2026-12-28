> [!CAUTION]
> **Not validated for religious use.** Taharri's calculation policy and fiqh assumptions have not been independently reviewed by a qualified scholar. Do not rely on its results to determine or discharge your zakat obligations. The project is shared for technical and scholarly review. Seek guidance from a qualified scholar regarding your circumstances.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="src/assets/identity/taharri-horizontal-reversed.svg">
    <source media="(prefers-color-scheme: light)" srcset="src/assets/identity/taharri-horizontal.svg">
    <img src="src/assets/identity/taharri-horizontal.svg" alt="Taharri — تحرّي" width="300">
  </picture>
</p>

<p align="center">
  A worksheet for reconstructing missed zakat from incomplete financial records.
</p>

<p align="center">
  <a href="https://waelbenazzeddine.github.io/taharri/">View the technical preview</a>
</p>

## Why Taharri?

In Islam, Zakat is an obligatory act of worship requiring Muslims with sufficient means to give a fixed share of their wealth to those in need each year. Zakat al-Maal applies to qualifying assets such as cash, savings, or gold—typically at a rate of 2.5%—under the rules of Islamic jurisprudence, including reaching a minimum threshold (nisab) and holding that wealth for a full lunar year (hawl).

Calculating zakat for the current year is straightforward when your finances are in front of you. Catching up on several missed years is much harder: old bank statements disappear, exact dates are forgotten, and you may no longer know what you held, when you crossed the threshold, or what you already paid. Taharri was built for that reality—separating confirmed records from assumptions instead of forcing you to guess exact numbers.

## The method

- Reconstruct historical balances from dated observations, ranges and reported financial events.
- Compare scenarios and measure which missing information would change the estimate.
- Compute conditional mathematical bounds when the available evidence permits it.

## Development

Requires Node.js 22.13 or newer.

```sh
npm ci
npm run dev
```

`npm run build` produces the standalone application in `dist/index.html`.

## Documentation

- [Technical user guide](docs/USER_GUIDE.md)
- [Calculation methods and conditional bounds](docs/MATHEMATICS.md)
- [Fiqh sources and implemented assumptions](docs/FIQH.md)
- [Questions awaiting scholarly review](docs/SCHOLARLY_REVIEW.md)
- [Limitations](docs/LIMITATIONS.md) and [historical data sources](data/SOURCES.md)
- [Architecture](docs/ARCHITECTURE.md) and [design](DESIGN.md)

The code is released under the [MIT License](LICENSE). The bundled market datasets retain their separate terms.
