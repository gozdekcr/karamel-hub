# 037 — P2-04 Statistics screen (v5: small fixes)

Date: 2026-12-02 · Prompt: `037-statistics-screen-v5.md`

## 1. Files

| File | Change |
| --- | --- |
| `src/domain/stats/goalProgress.ts` (+ test) | `weekGoalStatus`: met / minutes left (current week) / missed (past week) / null (no goal, future week) |
| `src/features/statistics/format.ts` (+ new `format.test.ts`) | `formatDuration`, `formatAxisTick` (plain "0") as pure functions; the hook uses them |
| `src/features/statistics/DailyBarChart.tsx` | Y axis labels via `axisTick` |
| `src/features/statistics/useStatistics.ts`, `SummaryTiles.tsx`, CSS module | Weekly tile second line |
| `src/locales/{tr,en}/statistics.json` | TR counters "{{met}}/{{counted}} günde/haftada tuttu"; `weekLeft`, `weekMet`, `weekMissed` |
| `e2e/statistics.spec.ts` | "left" in the current week, "not met" in last week, one "0" on the axis |
| `docs/UI_UX.md` §2.4 | The fixes |

## 2. Verified (run locally)

- Vitest: 32 files, 315 tests. Typecheck and lint are clean.
  - `weekGoalStatus` edge cases: not met yet (minutes left), exactly the goal, Sunday still
    "left", a past week met / missed, no goal, a future week.
  - The texts through i18next with the real locale files:
    - TR "1/3 günde tuttu", "1/1 günde tuttu", "1/4 haftada tuttu", "4 sa 36 dk kaldı",
      "✓ tuttu", "tutmadı";
    - EN unchanged, plus "4 h 36 min left";
    - the axis "0".
- pgTAP: 384 tests, PASS.
- e2e: 16 passed, 1 skipped (CSP, preview only).
- Preview e2e: 17 passed, with no CSP violation.

## 3. Not done / interpretation

- **Month view (my reading of "the same way"):** the second line shows the **current week**
  while the shown month is the current one. A past month shows no second line, because no
  single week is "the" week there. Tell me if you meant something else, e.g. the last
  week of the month.
- Turkish was not looked at in the browser; it is checked by the Vitest text test.
- No mutation check this round (not asked).

Suggested commit message: `fix(stats): axis zero, weekly goal status line, Turkish counters`
