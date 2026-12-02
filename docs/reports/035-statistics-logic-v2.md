# 035 — P2-02 Statistics logic (v2)

Date: 2026-12-02 · Prompts: `035-statistics-logic.md` (plan), `035-statistics-logic-v2.md`

## 1. Files

| File | Change |
| --- | --- |
| `src/domain/stats/calendarDate.ts` (+ test) | Calendar-day arithmetic on `'YYYY-MM-DD'`: `addDays`, `weekStart` (Monday), `monthStart`, `monthEnd`, `weekRange`, `monthRange`, `isIsoDate`. No timezone |
| `src/domain/stats/totals.ts` (+ test) | `sumMinutes`, `weeklyTotals`, `monthlyTotals`: sums of SQL daily minutes (ADR-0036) |
| `src/domain/stats/goals.ts` (+ test) | `goalStatus(minutes, goal)`: none / met / progress |
| `src/domain/stats/calendarTone.ts` (+ test) | `calendarTone(minutes)`: UI_UX.md §6.2 steps |
| `src/domain/stats/streakRing.ts` (+ test) | `STREAK_DAY_MINUTES = 25` (display copy, points to the SQL check), `streakDayProgress` |
| `src/domain/stats/today.ts` (+ test) | `liveTodayMs`, `todayMinutes`, `isDayOver`: the running session's part inside today, from `get_today` bounds and the server-corrected `now`; reuses `elapsedStudyMs` |
| `src/data/stats/statsSchemas.ts` (+ test) | Zod schemas for `get_daily_minutes`, `get_streak`, `get_today` |
| `src/data/stats/stats.ts` | RPC calls |
| `src/data/stats/useStats.ts` | `STATS_KEY = ['stats']`, `useDailyMinutes`, `useStreak`, `useToday` (ADR-0034) |
| `src/data/timer/timerSchemas.ts` | `timestamp` exported (reused by `data/stats`) |
| `docs/DATABASE.md` §7 | "repeated for display" note on the 25-minute threshold |
| `docs/ROADMAP.md` | P2-02 done and what is left for P2-05; P2-07 refreshes `['stats']` |
| `docs/ARCHITECTURE.md` §2, `docs/CURRENT_STATE.md` | `data/stats/useStats.ts`; P2-02 done |

## 2. Verification

- `npm run test`: 25 files, 246 tests passed (42 in `domain/stats`, 7 in `statsSchemas.test.ts`).
- `npm run typecheck`, `npm run lint`: clean (lint first asked for messages on `toThrow()`;
  the schema tests now use `safeParse(...).success`).
- Mutation check (copies in the session scratchpad, restored with the Edit tool, `cmp` and
  SHA-256 equal, copies deleted, all 246 tests passed again):

| # | Mutation | Failed |
| --- | --- | --- |
| 1 | `streakRing.ts`: `>=` → `>` | 1: "shows the ✓ at exactly 25 minutes" |
| 2 | `today.ts`: no clipping at today's start | 3: session started before today, pause across midnight, open pause from before midnight |
| 3 | `calendarTone.ts`: 30 → 31 | 1: "30 minutes → tone2" |

- Not done: no Playwright run (no UI changed); hooks are not used by any screen yet, so
  they are checked only by typecheck.

## 3. Notes

- The SQL comment pointing to `STREAK_DAY_MINUTES` was not added: it would need a new
  migration only for a comment (user's instruction in task 035-v2).
- Left for P2-05: refresh `['stats']` when a session ends, refetch at `day_ends_at`, move
  `useActiveSession` and the clock-offset hook from `features/timer` to `data/`.
