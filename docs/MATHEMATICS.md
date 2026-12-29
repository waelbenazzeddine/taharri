# Calculation methods and exact arithmetic

## Annual calculation

Taharri assesses directly supplied monetary balances on reported actual due dates or on civil Hijri anniversaries of a working first-qualification date. A date entry retains its original precision: Gregorian day, month, year, date range, or exact civil Hijri date (`AH YYYY-MM-DD`). For an approximate window, the default working day is the midpoint up to the review date unless the user sets a preferred date. Alternative schedules preserve the original lunar month and day and keep the original 30th-day anchor after shorter years clip an anniversary. A reported drop below Nisab stops the active schedule; a reported recovery restarts it. Unknown recovery leaves later dates unresolved unless the user confirms savings stayed below Nisab through the review date.

Where eligibility is established by the user, the estimator honors the reported completed Hawl. Otherwise it compares the working balance with the selected historical Nisab (`lower`, `gold`, or `silver`) at an exact rate of 1/40.

### Younger independent savings (_mal mustafad_)

When a user records younger independent savings (`recent`) included inside a date's balance, the estimator applies one of three explicit, user-selectable rules (`policy.recentSavings`):

1. **`review` (default):** If gross wealth meets Nisab (`wealth >= nisab`) while subtracting younger savings leaves the matured portion below Nisab (`wealth - recent < nisab`), the row is **excluded from the automatic total** and flagged as unresolved for scholarly review, rather than silently taxing an ambiguous sub-Nisab matured amount. When `wealth - recent >= nisab`, the matured portion is assessed at 1/40.
2. **`mature-only`:** Nisab is tested strictly on the matured balance (`wealth - recent`). If `wealth - recent < nisab`, the row's estimate is `0`, while retaining a sensitivity caution and flagging Hawl continuity for confirmation.
3. **`include-in-hawl`:** Younger additions join the active Hawl, so gross wealth (`wealth`) is tested against Nisab and assessed at 1/40, with an explicit caution noting that excluding younger additions would leave matured savings below Nisab.

### Multi-currency valuation

Annual amounts are homogeneous in the chosen calculation currency (`EUR`, `USD`, `GBP`, `CAD`, or `CHF`). For a non-EUR estimate, the EUR Nisab interval is multiplied by the target currency's ECB reference rate per EUR on that date (or the preceding ECB business day within up to 4 calendar days on documented closures), rounding interval endpoints outward. Matching payment amounts and liabilities remain in their reported currency. Cross-currency USD-to-EUR payment credits apply only within documented bounds; other cross-currency settlements require manual review. [Historical coverage and dates](../data/SOURCES.md)

## Reconstructing missing balances

Exact dated statements stay on their own dates. Approximate memories and events are placed on a working day inside their recorded window, while sensitivity analysis varies that day. User-reported period ranges constrain candidate balances, and contradictions produce explicit issues. Accepted proposals, edited amounts, and rejected proposals stay separate from historical evidence.

- **Linear (`linear`):** Interpolates linearly by elapsed civil days between surrounding dated anchors.
- **Piecewise constant (`stable`):** Carries the preceding balance forward until the next observation.
- **Event-adjusted (`events`):** Subtracts documented net event changes from the slope between anchors, then adds cumulative event changes through the target day so both anchors are matched exactly.
- **Covered cash flows (`flows`):** Accumulates documented inflows, outflows, and valuation changes from an opening balance inside an explicitly attested coverage window, reconciling any closing balance.

Monthly savings and income records prorate partial months by civil days. Internal transfers and purchases of eligible assets within the monetary pool contribute zero net change. Reported Zakat payments never mutate historical balances automatically. Proposed balances are computed internally in exact fixed-point ticks and rounded cleanly to two decimal places in proposal headings for readability.

## Scenarios and sensitivity

- **Confirmed information:** Includes only established due dates, exact balances, and confirmed credits (labeled as a partial subtotal whenever coverage is incomplete).
- **Central reconstruction:** Uses working dates, accepted or enabled proposals, and recorded confirmed credits.
- **Lower and higher scenarios:** Smallest and largest complete outcomes across evaluated alternatives; any candidate schedule omitting an established obligation or valid confirmed payment link is rejected for review instead of silently dropping an obligation.
- **Custom scenario:** Lets the user test explicit combinations of date, wealth, price, and hypothetical payment-allocation choices.
- **Sensitivity ranking:** Varies one input or related group at a time from the central case and ranks resulting differences in complete outcomes. First-date windows up to 366 days are evaluated exhaustively day by day; longer windows use deterministic sampling. No probability distribution is assumed.

## Precision and calendar

Decimal inputs accept up to eight decimal places and are stored as `bigint` ticks of $10^{-8}$ (`SCALE = 100_000_000n`). Ratio and currency conversions round lower endpoints down and upper endpoints up (`floorDiv` / `ceilDiv`). Assessment retains the exact factor 1/40 without rounding error by storing liability ticks at `COST_SCALE = 40n * SCALE`. No floating-point comparison establishes Nisab eligibility.

The tabular civil Hijri epoch is Julian day number 1,948,440 (19 July 622 CE proleptic Gregorian), cross-checked in automated tests against ICU's civil Islamic calendar across centuries. Locally observed lunar months can differ by a day or two; use reported known due dates for material exceptions. [USNO calendar reference](https://aa.usno.navy.mil/downloads/c15_usb_online.pdf#page=23) · [USNO Islamic observances](https://aa.usno.navy.mil/data/islamic_observances)
