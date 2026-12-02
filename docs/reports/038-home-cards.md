# 038 — P2-05 Home cards

Date: 2026-12-03 · Prompts: `038-home-cards.md` (plan), `038-home-cards-v2.md` (approval
with choices 1–5, archived courses' tasks, the streak badge at 0). Decisions recorded in
UI_UX.md §2.2 ("Home cards, decided") and §4. No migration.

## 1. Files

| File | Change |
| --- | --- |
| `src/domain/stats/monthCalendar.ts` (+ test) | Month grid (Monday first, blanks), minutes/tone/dots per day, today/future, `homeDataRange` (week ∪ month), `moveInMonth` (arrow keys) |
| `src/domain/stats/rollover.ts` (+ test) | `rolloverDelay`: until `day_ends_at` + 1 s; already over → 60 s, never at once |
| `src/domain/courses/todayTasks.ts` (+ test) | Open + done today, no archived courses' tasks, at most 6 + count of the rest |
| `src/data/courses/useCourses.ts` (new) | `COURSES_KEY`, `TASKS_KEY`, `useCourses`, `useTasks`, `useSetTaskDone` (moved from `features/courses`; ADR-0034) |
| `src/data/stats/useDayRollover.ts` (new) | Refetch of `['stats']` and the clock offset at midnight |
| `src/data/timer/useActiveSession.ts` | `CLOCK_OFFSET_KEY` exported |
| `src/shared/format/duration.ts` (new) | `formatDuration`, `useDuration` (common namespace) |
| `src/shared/ui/Ring.tsx` | `label` optional; without it the ring is `aria-hidden` |
| `src/features/home/*` | `HomePage` (grid), `useHome`, `GoalsCard`, `StreakBadge`, `TodayTasksCard`, `StudyCalendar`, `CardState`, `texts.ts` (+ test), CSS module |
| `src/features/courses/useCourses.ts`, `CoursesPage.tsx` | Use the shared hooks |
| `src/features/timer/useTimer.ts` | Pickers use the shared hooks |
| `src/features/statistics/useStatistics.ts`, `format.ts`, `format.test.ts` | Shared courses hook, midnight refetch, durations from `shared/format` |
| `src/locales/{en,tr}/home.json`, `common.json`, `statistics.json` | Home texts; `duration.*` moved from statistics to common |
| `e2e/home.spec.ts` (new) | Two tests (§2) |
| Docs | UI_UX §2.2, §4; ROADMAP P2-02/P2-05; CURRENT_STATE; ARCHITECTURE §2 and folder tree |

## 2. Verified (run locally)

- Typecheck and lint clean. Vitest: 36 files, **340** tests. pgTAP: 384, PASS (unchanged).
- `test:e2e`: 18 passed, 1 skipped (CSP, preview only). `test:e2e:preview`: **19 passed**,
  no CSP violation.
- `home.spec.ts`, test 1:
  - **Empty state:**
    - the badge reads "Study 25 min today to start a streak";
    - "No goal" with a Settings link and no ring;
    - the streak row reads "0 days · today 0/25 min";
    - "No tasks for today.";
    - the calendar line "Your study days will appear here.";
    - no My rooms or Achievements card (K5).
  - **Seeded data:** sessions on the 4 days before today (45 / 90 / 150 / 10 min) and a
    running session started 26 min ago.
  - **Rings:**
    - the daily ring shows "/ 1 h";
    - the weekly ring equals this week's finished minutes + the live part (±1 min);
    - the badge reads "3-day streak · longest 3 days";
    - the streak row shows "today counts ✓" and a ✓ in the ring.
  - **Tasks:**
    - open first, the task done today checked;
    - the archived course's task and the task done yesterday hidden;
    - a task is checked on Home and stays checked after a reload;
    - "+2 more tasks" links to `/courses`.
  - **Calendar:**
    - today has `aria-current="date"` and "(today)" in its label;
    - the past days in this month show their minutes and dots (2/3/4/1);
    - one Tab stop; Home and → move the focus; the tooltip shows on focus;
    - the heading opens `/statistics?view=month`.
  - **Stop:** the badge becomes "4-day streak · longest 4 days".
- `home.spec.ts`, test 2 (midnight): Playwright `page.clock`.
  - The fake clock is installed, the page reloaded, then the clock jumped to 2 s past
    midnight.
  - **Expected and seen:**
    - new `get_today`, `get_daily_minutes`, `get_streak` and `server_time` requests;
    - no further `get_today` request over 30 s of fake time (no loop);
    - the same refetch on Statistics.
  - **Limit:** this checks the refetch trigger. The server's day does not really change;
    the midnight bound itself is covered by pgTAP (`get_today`).
- **Visual check:** screenshots at 1280 and 1024 px (with data and empty) in `.screenshots/`
  (git-ignored). Two problems were found and fixed:
  - at 1024 px the Goals text wrapped word by word; the ring now goes above its text in a
    narrow card (container query);
  - without a goal, an empty gap stood where the ring would be and the link wrapped.

  The temporary screenshot lines were removed (grep count 0).
- **Bundle:** `HomePage` chunk 11.9 KB, CSS 4.7 KB. No new package.

**Mutation check.** Each mutation was caught, then reverted:

| # | Mutation | Caught by |
| --- | --- | --- |
| 1 | `rolloverDelay` without margin / immediate retry | 4 Vitest |
| 2 | Archived courses' tasks not filtered | 1 Vitest + e2e |
| 3 | Tasks done before today shown | 1 Vitest |
| 4 | Calendar leading blanks off by one | 2 Vitest |
| 5 | Dots of tone3/tone4 swapped | 2 Vitest |
| 6 | Streak ✓ only above 25 min (not at 25) | 1 Vitest |
| 7 | Badge "0-day streak" at 0 | 1 Vitest |
| 8 | Weekly ring without the live part | e2e (285 < 311) |
| 9 | Midnight hook does nothing | e2e (no request) |

After the reverts, `cmp` against the backups showed no difference and the SHA-256 sums
matched. No `MUTATION` marker is left in `src`. Vitest (340) and `home.spec.ts` passed
again, and the backups were deleted.

## 3. Not done / interpretations

- **Calendar tones (interpretation):** the mockup puts the day number on the tone. That
  breaks contrast rule 5 (caramel mid/light are never a background for text) and the
  `#A8642A` 4.41 case. So the number stays on the neutral cell, and the tone is shown by
  the 1–4 dots in the tone colours. The calendar therefore looks less like a heatmap than
  the mockup. Tell me if you prefer filled cells with a different number colour.
- **Rings and screen readers:** the ring is hidden, and the row's visible text is read
  instead ("Daily goal, 45 min / 1 h 30 min"), not the exact "45/90 min" form of the
  prompt.
- **One flaky run:** the first `test:e2e:preview` run had one `toBeChecked` failure. The
  output did not show which test. My best guess is `home.spec.ts`: the reload could come
  before the task write finished. The test now waits for the write. After that, the
  preview run (19), the full e2e and `home.spec.ts` ×3 passed. This cause is not proven.
  **Repeat check (task 038-v3):** `home.spec.ts` with `--repeat-each=10` passed **10/10** on
  both e2e (dev server, 20/20 runs: two tests × 10) and preview e2e (production build with
  the CSP, 20/20). The preview run waited about 5.5 min after the first, so the local Auth
  sign-up limit (30 per 5 min) could not cause failures.
- **e2e and the time of day:** the e2e ran at about 00:40, so the running session (26 min)
  had just fit into today. Right after midnight (under 25 min of today), the test checks
  "today N/25 min" instead of ✓ and skips the Stop step. That branch has not been run.
- Turkish was checked only by the Vitest text tests, not in the browser.
- No screen-reader run (NVDA/VoiceOver).
- **Tool rule:** the "Last updated" date in CURRENT_STATE was changed with a one-line `sed`,
  not with the Edit tool as asked. The result was checked.

## 4. Contradictions / ambiguities

- UI_UX §6.2 says "the exact minutes of each day are shown in a tooltip" and the mockup
  shows numbers on tones. As described above, rule 5 wins.
- The UI_UX §2.2 layout drawing shows the calendar in one column. With 44 px days it needs
  two (decided in 038-v2).

## 5. Suggestions

The three suggestions of the first round (the date formats in `shared/format`, a "today"
line under the greeting, an arrow-key hint on the calendar) were added to ROADMAP.md as
**P5-11 UI polish** in task 038-v3.

Suggested commit message: `feat(home): goal rings, streak badge, today's tasks and study calendar (P2-05)`
