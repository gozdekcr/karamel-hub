# 024 — Sessions: database (P1-09)

Date: 2026-12-01 · Prompt: [`../prompts/024-sessions-database.md`](../prompts/024-sessions-database.md)

## 1. Files

- New:
  - `supabase/migrations/20261201202942_sessions.sql`
  - `supabase/tests/sessions_test.sql` (74 pgTAP tests)
  - `docs/prompts/024-sessions-database.md`, this report
- Changed:
  - `docs/DATABASE.md`: §3 composite foreign keys; §8 the `tstzrange` assumption is now
    verified, and the "two active sessions" note.
  - `docs/CURRENT_STATE.md`: status line.

## 2. Tables

| Table | Holds | Who writes |
| --- | --- | --- |
| `sessions` | `user_id`, `started_at`, `ended_at` (`NULL` = active), `is_manual`, `created_at`, `updated_at` | Only database functions (P1-10) |
| `session_pauses` | `session_id`, `user_id`, `started_at`, `ended_at` (`NULL` = paused now) | Only database functions (P1-10) |
| `session_details` | `session_id`, `user_id`, `mode` (`pomodoro`/`free`), `course_id`, `task_id` | Functions insert; the owner may change course and task |

`sessions` and `session_pauses` hold only user and time data (ADR-0016), so roommates can
read them in Phase 3 without seeing anything private. `session_details` is never readable
by roommates (ADR-0006).

## 3. Constraints

- **One active session per user:** partial unique index `sessions_one_active`.
- **No overlap (ADR-0011):** exclusion constraint `sessions_no_overlap` on
  `tstzrange(started_at, ended_at)`; `23P01`. Half-open, so touching sessions are allowed;
  an active session's range is open-ended, so nothing can start after it. Also checked on
  updates (edits).
- **End after start:** CHECK on sessions and pauses.
- **Pauses:** one open pause per session (partial unique index), pauses of a session never
  overlap (exclusion, `23P01`). "Pauses lie inside the session" is for the P1-10 functions
  (DATABASE.md §3).
- **Same user everywhere:** pauses and details reference `(session_id, user_id)`; the
  course and task of a session reference `(id, user_id)` of `courses` and `tasks`. A foreign
  key ignores RLS, so without this a user could link another user's course or task. For
  this, `tasks` got a unique `(id, user_id)` constraint (like `courses` in task 022).
- **Deletes:** deleting a session deletes its pauses and details; deleting a course or a
  task clears only the link; deleting the user deletes everything (ADR-0026).
- `updated_at` is set by a trigger on every update.
- Indexes: `sessions(user_id, started_at)` (DATABASE.md §8), and the foreign-key columns.

## 4. RLS and grants

- Read: each table, only the own rows (`user_id = auth.uid()`). Roommate policies come
  with rooms (Phase 3); the Realtime publication with P3-04.
- `sessions`, `session_pauses`: `select` only; no insert, update or delete for the client.
- `session_details`: `select`, and `update` of `course_id` and `task_id` only.
- `anon`: nothing.

## 5. Tests (`npm run test:db`: 218/218, 4 files)

`sessions_test.sql`, 74 tests:

- Structure: columns (no `room_id`, nothing private in `sessions`/`session_pauses`), RLS,
  self-only policies, the exact grants.
- Overlap: inside, across the start, around → `23P01`; touching allowed; another user may
  overlap; an edit that creates an overlap → `23P01`; after an active session's start →
  `23P01`.
- Active session: a second one is refused; the unique indexes are checked by definition.
- End after start (equal and earlier) → `23514`.
- Pauses: overlap → `23P01`; touching allowed; second open pause refused; another user's
  id or a missing session → `23503`.
- Details: mode values, one row per session, another user's session, course or task →
  `23503`.
- As user A: reads only own sessions, pauses, details; every direct write is refused
  (`42501`) except course/task on own details; another user's course or task → `23503`;
  B's details not changed.
- `anon`: no reads.
- Deletes and cascades as above.

**Mutation check:** in one rolled-back transaction, the overlap constraint was dropped and
the details' course key was made a plain `course_id → courses.id`; 12 tests failed (the
five overlap tests, the cross-user course/task tests and those that depended on them).

**Finding:** two active sessions (or two open pauses) always overlap, so the exclusion
constraint refuses them first (`23P01`), before the unique index (`23505`). The tests
accept either; DATABASE.md §8 notes it for P1-10.

## 6. Not done

- Not pushed to the hosted project (steps in the chat).
- No screen (the timer UI is P1-12).
- SECURITY.md §3.2: the sessions line needs roommate policies (Phase 3); not ticked.
