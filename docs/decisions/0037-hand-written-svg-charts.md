# ADR-0037: Hand-written SVG bar chart instead of Recharts

- **Status:** Accepted (by the user in task 037-v3, 2026-12-02)
- **Date:** 2026-12-02
- **Partially supersedes ADR-0015** (its "Charts: Recharts" item only; i18n, router and
  validation stay).

## Context

ADR-0015 chose Recharts for bar and line charts. The Statistics screen of Phase 2 was
designed in task 037 (P2-04 round 1, accepted in task 037-v2):

- It has **one chart**: study time per day as bars (7 or 28–31), with a dashed goal line
  and a ✓ under the days that met the daily goal.
- The per-course breakdown is a plain HTML list with bars (task 037-v2, Q2), so it needs no
  chart library.
- The Home study calendar is already a small custom grid (ADR-0015).

What task 037 found about Recharts 3.11.3 (report `docs/reports/037-statistics-screen.md`
§5):

- **Bundle size.** The complete UMD build is 688 KB minified, 182 KB gzip (React excluded).
  The app's main chunk is 92 KB gzip. Tree-shaking makes it smaller, but Redux Toolkit,
  Immer and parts of d3 always come along. It also needs the peer dependency `react-is`.
  This is an upper bound measured on the package, not in a build of this app.
- **Accessibility.** With its default `accessibilityLayer`, the chart's `<svg>` gets
  `role="application"` and a tab stop, but no text a screen reader can read. The screen
  needs a table equivalent anyway (task 037 §6), so the layer would be turned off.
- **CSP.** The code search found no `eval` and no inline style elements. Styles are set
  through the CSSOM, which `style-src 'self'` allows. This was not tested in a real build.

## Decision

- Charts are **hand-written SVG React components** in `features/` (e.g. a `DailyBarChart`),
  with no chart library. Scales and tick values are small pure functions in
  `domain/stats`, tested with Vitest (ADR-0002).
- Recharts is **not installed**. A future chart type that is clearly too much to
  hand-write needs a new ADR.
- **Accessibility rules for charts:**
  - The SVG is `aria-hidden`.
  - The same data is available as a real `<table>` behind a "Show as table" button (44 px,
    `aria-expanded`).
  - Meaning never depends on colour alone: ✓ marks, a labelled dashed goal line, text
    labels.
  - Graphics colours meet 3:1 and text meets 4.5:1 (UI_UX.md §6.2).
- **Styling:** colours and sizes come from CSS classes and tokens. Positions are SVG
  attributes (`x`, `y`, `width`, `height`), not inline `style`, so nothing depends on how
  the CSP treats styles. Labels use `Intl` and i18n (ADR-0010, ADR-0015).

## Alternatives considered

- **Recharts (ADR-0015)**: rich and tested, but heavy for one bar chart. Its default
  keyboard and screen-reader layer would be turned off and replaced by a table anyway.
- **A lighter chart library** (e.g. a small SVG chart package): still a dependency to
  review and update for one chart; not researched.
- **HTML/CSS bars only** (like the per-course list): enough for bars, but the goal line and
  the axes are simpler to draw in SVG.

## Consequences

- No new dependency; the Statistics chunk stays small, and no CSP behaviour of a third
  party has to be checked.
- Our own code must handle scales, ticks, the goal line, the empty state, month views with
  31 bars and the minimum window width of 1024 px. Tooltips are not built; the table gives
  the exact values.
- ADR-0015 is "Partially superseded by ADR-0037" (charts item). CURRENT_STATE.md,
  ARCHITECTURE.md, UI_UX.md §2.4 and ROADMAP (P2-04) were updated in the same change
  (task 037-v3).
- TECH_RESEARCH.md §3 stays as history of the research.

## Open points

- None beyond acceptance.
