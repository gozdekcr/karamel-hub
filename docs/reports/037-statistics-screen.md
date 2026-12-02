# 037 — P2-04 Statistics screen, round 1 (proposal)

Date: 2026-12-02 · Prompts: `037-statistics-screen.md` (proposal),
`037-statistics-screen-v2.md` (decisions), `037-statistics-screen-v3.md` (ADR-0037
accepted, documents updated) · **Status: Accepted in task 037-v2**, with the changes in
§0; the chart technology in ADR-0037, accepted in task 037-v3. No code was written and no
package was installed in round 1.

## 0. Decisions (task 037-v2)

| # | Topic | Accepted |
| --- | --- | --- |
| D1 | Moving between ranges (Q1) | Week / Month switch, ‹ › arrows, "This week/month" button; "›" disabled on the current range, "‹" not limited; the range is kept in the URL and validated with Zod |
| D2 | Per-course chart (Q2) | Plain HTML list of horizontal bars, one colour, largest first, time as text |
| D3 | Sessions without a course (Q3) | One "No course" row, always last |
| D4 | Archived courses (Q4) | In their place by size, labelled "(archived)" |
| D5 | Running session (Q5) | Today's bar adds the live part (same helper as the Home rings); the per-course list adds it to the session's course |
| D6 | Per-course SQL | `get_course_minutes(p_from, p_to)` as in §3; **no `private` core** with a `user_id` |
| D7 | Empty state | No "Add a session manually" button until P2-07; "Go to Home" only |
| D8 | Weekly goal in the month view | The full Monday–Sunday weeks touching the month |
| D9 | Daily average | Total ÷ the days of the shown range that have started up to today (today included, future days not counted). A past range divides by all its days |
| D10 | Chart technology | **Hand-written SVG bar chart instead of Recharts**: ADR-0037, accepted in task 037-v3 (partially supersedes ADR-0015's charts item). §5 below is the evidence for it |
| D11 | Goal tiles and the current day/week (task 037-v4) | Today and the current week have not ended: in "met on Y of X days" and "met in N of M weeks" they count (numerator and denominator) only once their goal is met; not met yet, they are left out entirely, like "today is not missed until it ends". Future days and weeks never count. The daily average stays as D9 |

Round 2 builds this; it does not start before the user asks. Where §1–§6 below differ from
this table, the table wins. In particular, §5 and §6's Recharts items are replaced by
ADR-0037.

Sources read: UI_UX.md §1, §2.2, §2.4, §4, §6.2; ADR-0015, ADR-0036; DATABASE.md §1.1,
§5.7, §7; `docs/design/home-mockup.png`; the Home, Courses and Settings pages (card grid).

## 1. Screen

Same frame as the other pages: page title, then cards on the app background in a grid of
three columns (min. window width 1024 px, UI_UX §1). One range is chosen at the top and
every card shows that range.

```
┌────────────────────────────────────────────────────────────────────────────┐
│ Statistics                                                                 │
│ [ Week | Month ]     [‹]  23 – 29 November 2026  [›]   [This week]         │ ← A
├────────────────────────────────────────────────────────────────────────────┤
│ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │
│ │ Total        │ │ Daily average│ │ Daily goal   │ │ Weekly goal  │        │ ← B
│ │ 11 h 20 min  │ │ 1 h 37 min   │ │ met 5 / 7 d. │ │ 11 h / 15 h  │        │
│ └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘        │
│ ┌────────────────────────────────────────────┐ ┌─────────────────────────┐ │
│ │ Study time per day                         │ │ Per course              │ │
│ │  3h ┤        ▇▇                            │ │ Calculus     ████ 4h 10 │ │
│ │  2h ┤- - - - ▇▇ - ▇▇ - - - - - - goal 2h - │ │ Physics      ███  3h 05 │ ← C, D
│ │  1h ┤   ▇▇   ▇▇   ▇▇   ▇▇        ▇▇        │ │ Chemistry    ██   2h 00 │ │
│ │     └───────────────────────────────────── │ │  (archived)             │ │
│ │      Mon  Tue  Wed  Thu  Fri  Sat  Sun     │ │ No course    █    1h 05 │ │
│ │       ✓         ✓    ✓    ✓         ✓      │ │                         │ │
│ │                        [Show as table]     │ │                         │ │
│ └────────────────────────────────────────────┘ └─────────────────────────┘ │
│ ┌────────────────────────────────────────────────────────────────────────┐ │
│ │ Session history — P2-07 (not shown until then, K5)                     │ │ ← E
│ └────────────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────┘
```

| Card | Shows | Data |
| --- | --- | --- |
| **A. Range bar** | Week / Month switch, previous / next, the range as text (`Intl`, ADR-0015), a "This week" / "This month" button when another range is shown | — |
| **B. Summary** (4 small tiles) | Total; daily average (total ÷ days of the range that have started, today included; D9); daily goal: days that met it, e.g. "met on 5 of 7 days"; weekly goal: this week's total / goal (month view: "met in 2 of 5 weeks"). A tile with no goal says "No goal" with a link to Settings (as Home, UI_UX §4) | `get_daily_minutes`, goals from `useMySettings`, `goalStatus` (`domain/stats`) |
| **C. Study time per day** (2 columns wide) | Bar chart, one bar per day (7 or 28–31). With a daily goal: a dashed goal line labelled "goal 2 h", and a ✓ under each day that met it | `get_daily_minutes`; today's bar includes the live part (question Q5) |
| **D. Per course** (1 column) | Courses of the range, largest first, a bar and the time in text; archived courses labelled; "No course" last (Q3, Q4) | new `get_course_minutes` (§3) |
| **E. Session history** | Place only: a full-width card under the charts, built in P2-07. Not shown before P2-07 (K5: no "coming soon" cards) | P2-07 |

**Month view:** C has 28–31 bars with every 7th label (Mondays) plus the hover/table values.
Weekly goal in B counts the full Monday–Sunday weeks touching the month (ADR-0022), so the
data range is widened to those Mondays and Sundays (at most 42 days, within the 366-day
limit).

### Empty state (no sessions at all)

```
┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
│ Total        │ │ Daily average│ │ Daily goal   │ │ Weekly goal  │
│ 0 min        │ │ 0 min        │ │ No goal →    │ │ No goal →    │
└──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘
┌────────────────────────────────────────────┐ ┌─────────────────────────┐
│ Study time per day                         │ │ Per course              │
│  (empty axes, days on the bottom)          │ │                         │
│   [Karamel]  Start your first session      │ │  Your courses will      │
│              [Go to Home]                  │ │  appear here            │
└────────────────────────────────────────────┘ └─────────────────────────┘
```

UI_UX §4 also lists **Add a session manually** for this state. That form is P2-07, so I
propose showing only "Go to Home" until P2-07 adds the button. A range with no study but
earlier sessions on other ranges shows zeros and the empty axes, without the invitation.

## 2. Open questions of K6 (with my recommendation)

**Q1. Moving between weeks and months**
- (a) Week / Month switch with ‹ › arrows and a "This week/month" button. **Recommended.**
  Weeks Monday–Sunday (ADR-0022), months by calendar. "›" disabled on the current range.
  "‹" not limited; an empty range shows zeros. The range is kept in the URL
  (`/statistics?view=week&from=2026-11-23`, validated with Zod, ADR-0015), so a reload or
  the back button keeps it.
- (b) A date picker for any range: more freedom, more UI, and the 366-day limit becomes
  visible to the user.
- (c) Fixed "last 7 / last 30 days", no navigation: simplest, but past weeks cannot be seen.

**Q2. Chart type of the per-course breakdown**
- (a) Horizontal bars, largest first, one colour, time written next to each bar.
  **Recommended.** Long course names fit, there is no colour coding, and it can be a plain
  HTML list with bars (no Recharts needed, natively readable by screen readers).
- (b) Pie / donut: hard to compare, needs one colour per course (colour-dependent), and
  ADR-0036 says per-course totals are rounded per course and are not to be shown as parts
  that add up exactly.
- (c) Stacked bars per day by course: rich, but needs a colour per course and a legend.

**Q3. Sessions without a course**
- (a) One row "No course", always last, in the same list. **Recommended.** The time was
  studied; leaving it out makes the list look like less.
- (b) Hidden. (c) Only a note under the list ("1 h 05 min without a course").
- Assumption to check in round 2: if deleting a course sets the session's `course_id` to
  NULL, those sessions also fall into "No course".

**Q4. Archived courses**
- (a) Shown in their place by size, with an "(archived)" text label. **Recommended.**
- (b) Grouped into one "Archived courses" row. (c) Hidden.

**Q5. (new) The running session in C and D.** ADR-0036 lets TypeScript add only the
today part of the running session.
- (a) Today's bar in C adds the live part (same helper as the Home rings, refreshed once a
  minute), and D adds it to the session's course. **Recommended**, so Statistics and Home
  show the same numbers for today.
- (b) Finished sessions only, with a small note "the running session is added when it
  ends".

## 3. SQL function for per-course totals (built in round 2)

```
public.get_course_minutes(p_from date, p_to date)
returns table (
  course_id    uuid,          -- NULL = sessions without a course
  course_name  text,          -- NULL for the "No course" row
  archived     boolean,       -- false for the "No course" row
  study_seconds bigint,
  minutes      int            -- floor(study_seconds / 60)
)
```

- The caller is `auth.uid()`, `security definer`, `search_path = ''`, `EXECUTE` for
  `authenticated` only. Errors as `get_daily_minutes`: `not_signed_in`,
  `invalid_date_range`, `date_range_too_long` (**366 days**).
- Range: from midnight of `p_from` to midnight after `p_to` in the user's timezone (same
  bounds as §5.7). Finished sessions only (K3). Each session clipped to the range minus its
  clipped pauses; seconds summed per course, then rounded down (K2).
- Rows only for courses with study time > 0, ordered by `minutes desc`, the NULL row last.
  Name and `archived` are returned so the client does not need the archived courses list.
- **No `private` core with a `user_id`** (unlike §5.7). No later feature needs another
  user's courses, and room members must never see them (ADR-0006), so I propose not to
  create one.
- pgTAP plan: range edges at midnight, a session across the range edge, pauses, no course,
  archived course, another user's sessions not counted, range errors, grants.

## 4. Session history (P2-07)

Card E, full width, under the charts. Whether it follows the selected range is a P2-07
question; it is not designed here.

## 5. Recharts: bundle size and CSP

Checked on 2026-12-02 with `npm view recharts` and by unpacking `npm pack recharts@3.11.3`
in the session scratchpad (deleted afterwards). Not installed in the project.

- **Version and dependencies:** 3.11.3 is the latest (ADR-0015 saw 3.11.0). Dependencies:
  `@reduxjs/toolkit`, `react-redux`, `immer`, `reselect`, `es-toolkit`, `victory-vendor`
  (d3 parts), `decimal.js-light`, `eventemitter3`, `tiny-invariant`,
  `use-sync-external-store`. **`react-is` is a peer dependency**: it has to be installed
  too.
- **Size (measured):** the package's complete UMD build (all of Recharts, React excluded)
  is 688 KB minified, **182 KB gzip**. For comparison, today's build: main chunk 92 KB gzip,
  Supabase chunk 100 KB gzip. A bar-chart-only import is smaller after tree-shaking, but
  Redux Toolkit and Immer are always included. This is an upper bound, not the real size;
  round 2 measures the real chunk after the build.
- **Where it loads:** pages are already separate chunks (`HomePage-…js`,
  `SettingsPage-…js` in `dist/assets`), so Recharts would load only with Statistics. If
  card D is plain HTML (Q2a), only chart C uses Recharts.
- **CSP** (`style-src 'self'`, `script-src 'self'`). In the `es6` build, a search found no
  `eval`, `new Function`, `<style>` element, `insertRule` or `setAttribute('style', …)`.
  Styles are set through React `style` props and, for text measurement,
  `Object.assign(span.style, …)`. Both change styles through the CSSOM, which `style-src`
  does not block (only inline `style` attributes in markup or via `setAttribute` are
  blocked).
  - Source: the code search above plus my knowledge of the CSP spec. It was not run.
  - Round 2 checks it with `npm run test:e2e:preview`: the fixture fails any test on a CSP
    violation.
- **Accessibility default:** `accessibilityLayer` is on by default. The chart's `<svg>` gets
  `role="application"` and `tabIndex=0`, and the arrow keys move the tooltip. That gives a
  screen reader an "application" with no text, so §6 proposes turning it off and offering a
  table instead.

## 6. Accessibility

- **Chart C** (with ADR-0037, a hand-written SVG; without Recharts there is no
  `accessibilityLayer` to turn off): the `<svg>` gets `aria-hidden`, and the same
  data is a real `<table>` (caption "Study time per day, 23–29 November", columns Day,
  Time, Daily goal met).
  - **Recommended:** a "Show as table" button (44 px, `aria-expanded`) switches the card
    between chart and table, so keyboard and screen-reader users reach the table by
    Tab/Enter, and sighted users can read it too.
  - Alternative: a visually hidden table that is always present (screen readers only;
    sighted keyboard users get nothing).
- **Card D:** an HTML list (Q2a). The name and time are text, and the bar is decoration
  (`aria-hidden`).
- **Without colour:**
  - one bar colour;
  - goal-met days have a ✓ and the text in the table;
  - the goal line is dashed and labelled;
  - archived courses have a text label;
  - no legend that depends on colour.
- **Contrast:** bars in accent `#A8642A` on the card `#F4E9DC` = 3.88:1 (graphics need
  3:1, rule 3). Axis and value text in `#6B4F3C` (6.24:1), not in the accent.
- **Text and announcements:** durations are i18n texts ("2 h 15 min" / "2 sa 15 dk"); day
  and month names come from `Intl` (ADR-0015). The range text is announced politely when
  the range changes.

## 7. Contradictions / ambiguities

- Settled in task 037-v2: the empty-state button (D7), weekly goal in the month view (D8),
  no `private` core (D6).
- Task 037-v3: ADR-0037 accepted; ADR-0015 partially superseded. D1–D10 written into
  UI_UX.md §2.4 and §4, ROADMAP P2-04, CURRENT_STATE.md, DATABASE.md §7 and ARCHITECTURE.md.
  The ADR index (and ARCHITECTURE's ADR table) gained the missing ADR-0036 row, and
  ADR-0024's status there now reads "Partially superseded by 0036".

## 8. Not done

- No code, no migration, no package installed.
- The real Recharts chunk size and the CSP behaviour in a real build are not verified;
  that is round 2.
- No screenshot or visual mockup; only the text drawings above.
