# 025 — Timer functions (P1-10)

Date: 2026-12-01 · Prompt: [`../prompts/025-timer-functions.md`](../prompts/025-timer-functions.md)

## 1. Files

- New:
  - `supabase/migrations/20261201203951_timer_functions.sql`
  - `supabase/tests/timer_functions_test.sql` (74 pgTAP tests)
  - `docs/prompts/025-timer-functions.md`, this report
- Changed:
  - `docs/DATABASE.md` §5.1: what was built, error codes, pause-by-mode rule, `at`
    tolerance, ending earlier than now.
  - `docs/CURRENT_STATE.md`: status line.

No new table, no screen.

## 2. Functions

| Function | What it does | Refuses |
| --- | --- | --- |
| `start_session(mode, course_id?, task_id?)` | Session from `now()` + details row | No user; mode not `pomodoro`/`free`; another user's or missing course/task; an active session |
| `pause_session(at?)` | Free: pause from `now()`. Pomodoro: the break from the exact work-phase end | No active session; already paused; free with `at`; Pomodoro without `at`; `at` not within 1 s of (last Continue or start) + 25 min; phase end in the future |
| `resume_session()` | Closes the open pause at `now()` ("Continue" in Pomodoro) | No active session; not paused |
| `end_session(ended_at?)` | Ends at `now()` or at `ended_at`; closes or removes pauses at/after the end | No active session (double end); end before the start or in the future |

- All four are `security definer`, `search_path = ''`, check `auth.uid()` themselves and
  touch only the caller's rows (SECURITY.md F1–F2). `EXECUTE` for `authenticated` only
  (F3). Helpers (`private.require_user`, `private.lock_active_session`,
  `private.raise_timer_error`) are not callable over the API.
- Times are the server's (`now()`); the only client times are Pomodoro `at` (checked, and
  replaced by the server's exact value) and `ended_at` (between start and now).
- Errors: `P0001` with a code as the message (list in DATABASE.md §5.1).
- No rewards yet (Phase 4).

## 3. Tests (`npm run test:db`: 292/292, 5 files)

`timer_functions_test.sql`, 74 tests:

- Structure: the four functions, security definer with empty `search_path`, `EXECUTE` for
  `authenticated` only (not `anon`, not `PUBLIC`), private helpers not callable.
- `auth.uid()`: `anon` gets `42501`; `authenticated` without a user id gets
  `not_signed_in` from all four.
- Free flow (A): every refusal above; start at server time with course and task; second
  start refused; pause and resume at server time; future and before-start end refused; end
  while paused closes the pause; **double end** refused; a new session can start right
  after; another user's active session is never touched.
- Pomodoro (C): `at` required; future phase end refused; 1 minute before, 2 seconds after
  and the click time refused; 0.4 s off accepted and stored as the exact phase end; after
  Continue, the next phase is counted from the Continue, not from the start; stopping during
  the break closes it.
- Ending in the past (D): pause before the end kept, across the end cut, after it removed.
- Return values of all four.

**Mutation check:** in one rolled-back transaction, `pause_session` without the `at` check and
`end_session` without the "not in the future" check: 18 tests failed (the refusals and
the steps after them). The real functions were checked afterwards.

## 4. Interpretation to confirm

UI_UX.md §3.3 shows Pause/Resume only in free mode; in Pomodoro the only pause is the
automatic break. So `pause_session` in Pomodoro requires `at`, and free mode refuses it.
If a manual pause in Pomodoro is wanted, this rule and the phase calculation change.

## 5. Not done

- Not pushed to the hosted project (steps in the chat).
- Rewards (`end_session` steps 2–5), `heartbeat` (P5-03), edits and manual sessions (Phase 2).
- SECURITY.md §3.3 checkboxes: the auth.uid() line covers all API functions; not ticked
  while most do not exist yet.
