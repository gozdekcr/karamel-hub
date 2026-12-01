# 026 — Timer logic (P1-11)

Date: 2026-12-01 · Prompt: [`../prompts/026-timer-logic.md`](../prompts/026-timer-logic.md)

## 1. Files

- New (`src/domain/timer/`, pure TypeScript, ADR-0002):
  - `elapsed.ts` + `elapsed.test.ts`
  - `pomodoro.ts` + `pomodoro.test.ts`
  - `clock.ts` + `clock.test.ts`
  - `docs/prompts/026-timer-logic.md`, this report
- Changed: `docs/CURRENT_STATE.md` (status line).

No migration, no table, no screen. Times are epoch milliseconds; converting the database's
timestamps is for `data/` (P1-12).

## 2. What the module does

- **`elapsedStudyMs(session, now)`** (ADR-0003): (end or now) − start − pauses. An open
  pause counts until now, so the time stands still while paused. Pauses are clipped to the
  session; the result is never negative. Computed from stored times each time — never by
  counting ticks.
- `openPause`, `isPaused`, `wholeMinutes` (whole minutes like the database, ADR-0021),
  `splitDuration` (hours/minutes/seconds for the clock; the UI formats).
- **`pomodoroState(session, now)`** (UI_UX.md §3.3, #68, task 025-v2): `work` (round,
  phase start and end, time left), `breakDue` (25:00 has passed but no break is stored: the
  UI calls `pause_session(phaseEndsAt)`), `break` (time left of the suggested 5 minutes,
  `breakOver` after them; the break lasts until "Continue"), `ended`. The work phase starts
  at the last Continue or the start — the same rule as `pause_session` in the database.
  `WORK_MS` = 25 min, `BREAK_MS` = 5 min.
- **Server-time offset** (DATABASE.md §7): `offsetFromSample` (server time − middle of the
  round trip, like NTP), `bestOffset` (the sample with the shortest round trip; ignores
  samples where the local clock jumped back), `serverNow(localNow, offset)`. Which request
  supplies the server time is decided in P1-12.
- Live coin display: deferred to Phase 4 (ROADMAP).

## 3. Tests (Vitest 165/165; 27 new)

- Elapsed: no pauses, closed pauses, standing still during a pause, finished session,
  repeatable (no ticks), clipping and never negative, fully paused session; open pause;
  whole minutes; split.
- Pomodoro: 25/5 lengths; phase 1 countdown; `breakDue` at exactly 25:00; the exact phase
  end kept when the page comes back 45 minutes later; break countdown and `breakOver`
  without ending; phase 2 counted from Continue; rounds over several breaks; ended
  session; study time excludes breaks (#50).
- Clock: equal clocks, local clock behind and ahead, middle of the round trip, shortest
  round trip wins, clock jump ignored, a laptop 7 minutes ahead still shows the right
  elapsed time with the offset.
- Typecheck and lint pass.

**Mutation check:** two deliberate bugs (Pomodoro phase always counted from the start; offset
from the send time instead of the round-trip middle) made 7 tests fail. The files were
restored from copies and compared byte for byte (`cmp`).

## 4. Not done

- Where the server time comes from (a timestamp in a response, e.g. `start_session`'s
  `started_at`, or a small function): P1-12.
- Live coin display (Phase 4).
