# Contributing to Taharri

Taharri welcomes technical contributions as well as external domain, linguistic, and accessibility reviews.

## Local setup

Requires Node.js 22.13+ and Python 3.11+.

```sh
npm ci
npm run dev
```

Before opening a pull request, run the full validation suite locally:

```sh
npm run format:check
npm run lint
npm run typecheck
npm run data:validate
npm run test:data
npm test
npm run build
npm run build:web
npm run test:e2e
```

## Review tracks

### 1. Scholarly (_fiqh_) review

The highest-priority open work is independent review of the six questions in [docs/SCHOLARLY_REVIEW.md](docs/SCHOLARLY_REVIEW.md) against [docs/FIQH.md](docs/FIQH.md). When submitting a scholarly review, please cite the relevant ruling(s), juristic school or authority, whether a rule should change the default or become an explicit user option, and any edge cases where automated estimation should stop and flag the row for manual review.

### 2. Native Arabic & French linguistic review

All UI strings live in `src/locales/en.ts`, `src/locales/fr.ts`, and `src/locales/ar.ts`. Inline `tr()` calls are disallowed and verified by `tests/domain/international.test.ts`, which also enforces identical `{0}` interpolation placeholders and zero unused keys across all three catalogs.

### 3. Assistive-technology & accessibility review

Automated `axe-core` and keyboard/reflow checks run in Playwright, but manual audits with NVDA, VoiceOver, and JAWS (especially in Arabic RTL mode and on the scenario/audit tables) are welcome.

### 4. Engineering guidelines

- Keep runtime dependencies minimal (`zod` is currently the sole runtime dependency).
- Preserve exact `bigint` fixed-point arithmetic (`src/quantity.ts`)—never introduce floating-point comparisons for Nisab or Zakat totals.
- Preserve strict `connect-src 'none'` CSP compatibility across both `dist/index.html` and `dist-web/` (no external network requests, no `innerHTML`, no `eval`).
- Never silently alter historical market observations; see [data/SOURCES.md](data/SOURCES.md).
