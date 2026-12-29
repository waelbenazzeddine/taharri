---
name: Taharri
description: A worksheet for reviewing and estimating missed Zakat, styled in the Capri-sun editorial aesthetic.
colors:
  page: "#fffaf7"
  surface: "#fffefd"
  ink: "#3d2932"
  muted: "#6d5961"
  rose: "#984b67"
  rose-dark: "#793b54"
  line: "#efdedf"
  soft: "#fae9ee"
  cream: "#fcf8f0"
  sage: "#f0f3e7"
  rose-tint: "#faeaf0"
  dark-page: "#191216"
  dark-surface: "#231a20"
  dark-ink: "#fcf4f6"
  dark-muted: "#ccb7c0"
  dark-rose: "#e6a2bc"
  dark-rose-dark: "#f2bfd2"
  dark-line: "#44333d"
  dark-soft: "#3b2531"
typography:
  display:
    fontFamily: '"Playfair Display", Georgia, serif'
    fontWeight: 500
    heroSize: "clamp(62px, 6.5vw, 91px)"
    letterSpacing: "-0.073em"
  body:
    fontFamily: '"DM Sans", system-ui, -apple-system, "Segoe UI", sans-serif'
    fontSize: "15px"
    lineHeight: 1.55
  body-ar:
    fontFamily: '"IBM Plex Sans Arabic", "DM Sans", sans-serif'
    fontSize: "15px"
    lineHeight: 1.65
rounded:
  hero-card: "25px"
  reading-callout: "20px"
  card: "17px"
  pill: "999px"
---

## Overview

**Visual Direction** — Editorial rose-ivory worksheet inspired by Capri-sun.

Taharri (تحرّي) pairs the calm botanical warmth of Capri-sun (rose-ivory `#fffaf7`, plum ink `#3d2932`, rose accent `#984b67` / `#793b54`, Playfair Display + DM Sans, `blossom.svg` and `bough.svg`) with structured evidence tables, persistent pill navigation, and explicit scholarly disclaimers.

## Palette & Hierarchy

- **Page:** `#fffaf7` rose-ivory canvas with three subtle radial `.atmosphere` halos and 10 slow-drifting CSS `.petals` (`9–16px`, `17–28s`, max opacity `0.46`, `pointer-events: none`, `aria-hidden="true"`).
- **Primary Gradient Card (`.daily-card`):** Reserved for the Home overview card and the Estimate summary hero (`border-radius: 25px`, `#ebd5dc` border, warm `#fff8f6` to `#fbeef0` gradient, `bough.svg` watermark behind content).
- **Reading Callouts (`.scholarly-notice`, `.callout`, `.review-context`):** Cream gradient (`#fcf8f0` to `#fffaf7`), `20px` radius, `#e6ddd1` border, Playfair Display heading, `#e9ded2` hairline separators.
- **Cards (`.editor`, `.annual-row`, `.records li`):** `17px` radius, `1px` `#efdedf` border, `#fffefd` surface, soft short shadow, hover lift capped at `-3px` (`240ms`).
- **Status Tints:** Cream `#fcf8f0` (partial), sage `#f0f3e7` (exact), rose `#faeaf0` (estimate/active).
- **Dark Theme:** Warm plum-charcoal counterpart (`#191216` page, `#231a20` surface, `#fcf4f6` ink, `#e6a2bc` / `#f2bfd2` rose accents) preserving WCAG AA contrast.

## Typography

- **Playfair Display (500, + 500 italic):** Centered home wordmark (`62–91px`, `-0.073em`), section headings (`29–39px`), subheadings (`23–29px`), report totals, and short italic editorial taglines.
- **DM Sans (400–700):** `15px` base (`line-height: 1.55`), `14px` descriptions and callouts on mobile, tabular numerals for all financial data.
- **IBM Plex Sans Arabic:** Preserved for Arabic (`lang="ar" dir="rtl"`) with normal letter spacing and `1.65` line height. All WOFF2 fonts and OFL licenses are bundled locally.

## Layout, Motion & Accessibility

- Centered `.shell` max-width `1120px`, side margin `clamp(18px, 4vw, 56px)`. Breakpoints at `960px` (2 columns) and `620px` (1 column, mobile `bough` moves to bottom-right at `0.36` opacity).
- Sticky translucent `.category-bar` (`#fffaf7ed`, `backdrop-filter: blur(14px)`) with `44px` numbered pill steps and horizontal overflow scroll.
- Respects `prefers-reduced-motion` (static petals at `--rest`, opacity `0.25`, no motion) and user-controlled `#motion-control` pause/resume.
- Keeps the permanent scholarly-review notice visible both in-app and in `@media print`.
