# Implementation status

- [x] Verify source rulings on missed years, estimated amounts, the Hawl, and advance payments before revising the calculation.
- [x] Implement the unified annual missed-Zakat workflow with balance reconstruction, scenario comparison, and sensitivity ranking across EUR, USD, GBP, CAD, and CHF.
- [x] Add explicit younger-savings (_mal mustafad_) conventions (`review`, `mature-only`, `include-in-hawl`), excluding ambiguous dates from the automatic total by default.
- [x] Bundle verified daily NBU gold/silver observations and ECB FX series (`USD`, `GBP`, `CAD`, `CHF`), plus hardened local World Bank XLSX and CBAR XML imports.
- [x] Implement English, French, and Arabic interfaces from a single unified locale catalog (`src/locales/{en,fr,ar}.ts`), RTL layout, native date pickers, dark theme, and permanent in-app/print scholarly disclaimers.
- [x] Deliver dual CSP-sealed builds (`connect-src 'none'`): code-split web bundle (`dist-web/`) for GitHub Pages and standalone offline single-file HTML (`dist/index.html`).
- [x] Validate with property-based `fast-check` domain tests, Python data integrity tests, and Chromium + Firefox Playwright E2E coverage.
- [ ] Obtain independent scholarly review of the questions in [SCHOLARLY_REVIEW.md](SCHOLARLY_REVIEW.md).
- [ ] Obtain independent native linguistic (Arabic/French) and assistive-technology (screen reader) reviews.

[Design](../DESIGN.md) · [Architecture](ARCHITECTURE.md) · [Verification](V3-VERIFICATION.md)
