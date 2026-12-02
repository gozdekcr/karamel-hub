# 027 — Timer UI (P1-12)

Date: 2026-12-02 · Prompt: [027-timer-ui.md](../prompts/027-timer-ui.md)

## 1. What was built

- **Timer card on Home** (`src/features/timer/TimerCard.tsx`): Pomodoro / Free toggle,
  optional course and task, Start; while running the clock, the phase and the actions of
  the mode. Free: Pause / Resume / Stop. Pomodoro: Stop only during work (no manual pause,
  task 025-v2); on a break a countdown of the 5 minutes, then "The break is over…";
  Continue and Stop. Dark caramel `#8E5222` card, Nunito, 44 px controls, a light focus
  ring on the dark card. Home is minimal: only this card, two columns wide.
- **Timer strip** (`TimerStrip.tsx`) on every page except Home: mode, state, study time,
  Stop. Replaces the empty slot `src/app/layout/TimerStrip.tsx` (deleted).
- **Automatic break** (`PomodoroAutoBreak.tsx`, mounted once in the app layout): when the
  25 minutes are over and no break is stored, it calls `pause_session` with the exact phase
  end; a refused try is repeated after 1.5 s (server clock a moment behind, or another tab
  first). If the page was closed, the break is stored from the phase end when the app opens.
- **Stop** during a break that is due but not stored yet ends the session at the phase end
  (`end_session(p_ended_at)`), so the time after 25:00 is not study time (`stopPlan`).
- **Server time:** new function `public.server_time()` (migration
  `20261202095101_server_time.sql`), returning `clock_timestamp()`. The client takes three
  samples, keeps the one with the shortest round trip (`domain/timer/clock.ts`), and adds
  the offset to `Date.now()`; measured again every 10 minutes and on window focus. The
  screen redraws every 250 ms but always recomputes from `started_at` and the pauses
  (ADR-0003).
- **Data layer** `src/data/timer/`: active session read (sessions + pauses + details, Zod),
  RPC calls, error-code mapping (P0001 codes of task 025).
- **Domain** `src/domain/timer/display.ts`: what to show for a session at a server time
  (free / work / break, stored or due), `stopPlan`, `formatClock`.
- i18n namespace `timer` (TR + EN); unused `home.emptyTitle/emptyText` removed.
- Lint block for the new feature `timer` (ADR-0029); Home gets the card from the router
  (`<HomePage timerCard={<TimerCard />} />`) because features do not import each other.

## 2. Tests and checks (all run on 2026-12-02, local stack)

| Check | Result |
| --- | --- |
| `npx supabase migration up` (local only) | applied |
| `npm run test:db` (pgTAP, new `server_time_test.sql`: 7 tests) | 6 files, 299 tests, PASS |
| `npm test` (Vitest; new `display.test.ts`, `timerSchemas.test.ts`, `timerErrors.test.ts`) | 15 files, 182 tests, pass |
| `npm run test:e2e` (new `e2e/timer.spec.ts`) | 14 passed |
| `npm run typecheck`, `npm run lint` | clean |
| `npm run build` | builds; the known chunk-size warning (688 kB, was 656 kB) stays for P1-14 |

**e2e/timer.spec.ts:** free session with a task (course follows) → stored mode/course/task
checked in the database → Pause (clock stands still) → Resume → 10 minutes later (clock
10:0x, also after a reload) → strip on another page, not on Home → Stop ("Session saved").
Pomodoro → no Pause button → 3 s before 25:00 the page turns to the break by itself →
the pause row starts exactly at `started_at + 25 min` (database) → strip shows the break →
Continue → round 2 → Stop (25 min). Page closed for 40 minutes → break stored from 25:00,
"The break is over", study time 25 min.

**Deviation from ROADMAP ("with a fake clock"):** time passing is simulated by moving the
user's sessions and pauses into the past in the local database (`e2e/db.ts`, via
`docker exec` into `supabase_db_karamel-hub`), not by a Playwright fake clock. The timer
uses the server's clock, so a fake browser clock alone would make the database refuse the
break as "in the future".

**Mutation check:** with the `pause_session` call in `PomodoroAutoBreak` commented out, the
e2e test failed (the pause-row check); the file was restored from a copy (`cmp`).

**Visual check:** screenshots (TR, 1280 × 800 and 1024 × 768) of idle, work, break and
the strip were looked at; not stored in the repo.

## 3. Not done / not verified

- Not pushed to the hosted project (the user does the backup and `db push`).
- Not run in CI (the e2e helper relies on the container name, which is the same in CI).
- Browser notifications, tab title (P5-02); session summary with coins (P4-09); goal rings
  and the other Home cards (later tasks); live updates between tabs (Realtime, Phase 3) —
  another tab sees changes when it gets focus.
- Firefox/Safari not tried (Chromium only, like the other e2e tests).
