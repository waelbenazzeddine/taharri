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

Zakat is an obligatory act of worship in Islam. Zakat al-Maal concerns qualifying wealth and is subject to specific conditions, including the nisab (minimum threshold) and, where applicable, the hawl (a lunar year of ownership). Its rules belong to Islamic jurisprudence.

When zakat has been missed over several years, the dates, balances and payments needed to reconstruct the obligations may no longer be known. Taharri was developed to investigate this problem without confusing known facts with assumptions.

## The method

- Reconstruct historical balances from dated observations, ranges and reported financial events.
- Compare scenarios and measure which missing information would change the estimate.
- Compute conditional mathematical bounds when the available evidence permits it.

The calculation policy, assumptions and limitations are documented separately. The application is written in TypeScript, uses exact arithmetic for monetary calculations, and runs offline. Financial inputs stay in the browser.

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
