# 037 — P2-04 Statistics screen, round 2 (v4: build)

Date: 2026-12-02 · Prompts: `037-statistics-screen-v3.md` (plan), `037-statistics-screen-v4.md`
(approval, D11) · Decisions: `037-statistics-screen.md` §0 (D1–D11), ADR-0037.

## 1. Files

| File | Change |
| --- | --- |
| `supabase/migrations/20261202170750_course_minutes.sql` | `public.get_course_minutes(p_from, p_to)` (DATABASE.md §7): no `private` core, 366-day limit, rows with ≥ 1 minute, "No course" last. **Applied locally only** |
| `supabase/tests/course_minutes_test.sql` | pgTAP, 15 tests (§2) |
| `src/domain/stats/statsRange.ts` (+ test) | Week/month ranges, ‹ ›, current/future range, data range widened to whole weeks (D8), weeks of a range |
| `src/domain/stats/average.ts` (+ test) | D9 daily average, started days |
| `src/domain/stats/goalProgress.ts` (+ test) | D11 day and week goal counts |
| `src/domain/stats/chartScale.ts` (+ test) | Y axis top and ticks, bar height |
| `src/domain/stats/live.ts` (+ test) | D5: today's live minutes into the days; live ms into the course rows; "No course" last |
| `src/domain/stats/calendarDate.ts` (+ test) | `dayCount`, `daysOf`, `addMonths` |
| `src/data/stats/statsSchemas.ts`, `stats.ts`, `useStats.ts` (+ test) | `get_course_minutes` schema, call, `useCourseMinutes`; URL params schema (Zod) |
| `src/data/timer/useActiveSession.ts` (new) | `useActiveSession`, `useClockOffset`, `useServerNow(offset, tickMs)`, `useHasAnySession`: moved from `features/timer` (taken from P2-05) |
| `src/features/timer/useTimer.ts`, `TimerCard.tsx` | Use the moved hooks; ending a session invalidates `['stats']` (taken from P2-05) |
| `src/features/statistics/*` (new) | `StatisticsPage`, `RangeBar`, `SummaryTiles`, `DailyBarChart` (SVG + table), `CourseList`, `useStatistics`, `useStatisticsRange`, `format`, CSS module |
| `src/app/App.tsx`, `src/app/layout/menu.ts`, `src/app/i18next.d.ts` | Route `/statistics`, menu item live, namespace types |
| `src/locales/{en,tr}/statistics.json` | All texts |
| `.oxlintrc.json` | Import-rule block for `features/statistics` (required by `architecture.test.ts`) |
| `e2e/statistics.spec.ts` (new), `e2e/shell.spec.ts` | Statistics scenario; the shell test's "coming soon" check moved from Statistics to Rooms |
| Docs | UI_UX §2.4 (D11, build details), DATABASE §7, ROADMAP P2-02/P2-04, CURRENT_STATE, ARCHITECTURE §2, report 037 §0 (D11) |

## 2. Verified (run locally)

- `npx supabase migration up` (local stack). `npm run test:db`: 9 files, **384** tests, PASS.
  The new `course_minutes_test.sql` covers:
  - sessions across both range edges, and a pause across the range end;
  - K2 (6370 s → 106 min, where per session it would be 105);
  - "No course" last although larger, and a deleted course falling into "No course";
  - an archived flag, and under one minute left out;
  - a running session not counted, the 25-hour Berlin DST day, isolation between users;
  - 366/367 days, invalid ranges, `not_signed_in`;
  - security definer and `search_path`, grants (`authenticated` yes, `anon` no).
- `npm run test`: 31 files, **305** tests. `typecheck` and `lint` are clean. The D11 edge
  cases are tested: today met / not met, this week met / not met, exactly at the goal, a
  past range, the first day.
- `npm run test:e2e`: 16 passed, 1 skipped (CSP test, preview only).
- `npm run test:e2e:preview`: **17 passed**, CSP included. The fixture fails on any
  violation, so the SVG chart runs under the deploy's CSP without one.
- The statistics e2e checks:
  - the empty state, then seeded goals, courses (one archived) and last week's sessions,
    plus a running session;
  - today's bar includes the live part;
  - ‹ changes the URL (`?view=week&from=…`) and the tiles (2 h 45 min, average 23 min,
    "met on 1 of 7 days", "2 h 45 min / 5 h");
  - the course order and labels, 7 bars with a ✓, and the table (`aria-expanded`, 8 rows);
  - a reload keeps the range, "This week", the month view (bar count = days of the month);
  - a bad URL falls back to the current week;
  - Stop refreshes `['stats']`.
- **Visual check:** screenshots at 1280 and 1024 px in `.screenshots/` (git-ignored), taken
  with temporary lines in the spec that were removed afterwards. Three issues were found
  and fixed: a clipped y-axis label, small arrows, and a wrapping range bar at 1024 px.
- **Bundle:** `StatisticsPage` chunk 13.4 KB (4.6 KB gzip), plus the two locale files. No
  new package.

**Mutation check.** Each mutation was caught, then reverted:

| # | Mutation | Caught by |
| --- | --- | --- |
| 1 | D9 divisor = all days of the range | 4 Vitest |
| 2 | D11: today below the goal counted | 3 Vitest |
| 3 | D11: this week below the goal counted | 2 Vitest |
| 4 | Axis top ignores the goal | 1 Vitest |
| 5 | TS sort: "No course" not last | 1 Vitest |
| 6 | SQL K2: rounding per session | pgTAP 5 |
| 7 | SQL: no clipping at the range start | pgTAP 5 |
| 8 | SQL: "No course" not last | pgTAP 5 |

SQL mutations were applied with `drop function` + the mutated file in one local
transaction. After the reverts, `cmp` against the backups showed no difference and the
SHA-256 sums matched the ones taken before the mutations. The original function was applied
again; pgTAP (384) and Vitest (305) passed again. The backups were deleted.

## 3. Not done / not verified

- The migration is **not** on the hosted project; that is the user's step (`npm run
  db:backup`, `npx supabase db push --remote --dry-run`, `db push --remote`). The P2-01 and
  P2-03 migrations must go first, if not pushed yet.
- No screen-reader run (NVDA/VoiceOver). The structure was checked by e2e roles only:
  regions, table, `aria-pressed`, `aria-expanded`.
- Refetching when the day changes while the page is open (`day_ends_at`) is still P2-05.
- The e2e uses "today" from the database clock. Run just after midnight, the live part is
  shorter; the test allows that, but it was only run in the daytime.
- Turkish texts are only checked by the key-parity test and not looked at in the browser.

## 4. Contradictions / ambiguities

- DATABASE §7 (task 037-v3) said "rows for courses with time > 0". The function leaves out
  rows below one whole minute, so no "0 min" row appears. §7 was updated to say so. Tell me
  if you prefer every second to count.
- `['courses']` is now used as a query key by three features (Courses, timer, Statistics),
  each declaring it. It works because they share the key, but a shared hook in
  `data/courses` would be cleaner (suggestion below).

## 5. Suggestions

- Move the courses query to a shared `data/courses/useCourses.ts` hook (ADR-0034), so the key
  is written once.
- P2-05 can now reuse `useStatistics`' pieces for the Home rings (`useToday`,
  `useServerNow`, `todayMinutes`).

Suggested commit message: `feat(stats): statistics screen with per-course totals and SVG chart (P2-04)`
