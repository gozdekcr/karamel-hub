# ADR-0039: Room statistics from SQL (minutes and shared time, not intervals)

- **Status:** Accepted (choices made by the user in tasks 046-v2 and 047; accepted in task 047)
- **Partially supersedes:** [ADR-0005](0005-room-statistics.md) (its "MVP: compute in `domain/`" bullet and where the sweep-line runs; the definitions of member time, room total and shared time are unchanged)
- **Date:** 2026-12-03

## Context

ADR-0005 defines room statistics (member time clipped to membership intervals, room total,
shared time by sweep-line) and, as an MVP, computes them in `domain/` from sessions the
client reads, allowing a move to SQL later. Since then ADR-0036 decided that every value
grouped by the user's day comes from SQL, and personal statistics read minutes from SQL
functions. Reading roommates' raw session rows for statistics also exposes their full
times, including the parts outside a shared membership interval (SECURITY.md §2.1).

## Decision

Decided by the user in task 046-v2 (Phase 3 plan, K7, K8, K9):

1. **Room statistics come from a SQL function**, not from raw rows in the client. For one
   room and a range of days it returns **per member: minutes per day and in total**, and
   **the room's shared time** (per day and in total); the room total is their sum. It
   does **not** return session intervals.
2. **Clipping in SQL:** each session is clipped to the member's membership intervals in
   the room, to the range, and split at midnight; pauses are removed (ADR-0005, ADR-0036).
3. **Days and range in the viewer's saved timezone** (K8), as in personal statistics.
4. **Finished sessions only in SQL; the live part in TypeScript** (K9), the same method
   as personal statistics (ADR-0036): the active sessions' parts since the later of their
   start and the range start, minus pauses, with the clock corrected by `server_time()`.
5. **Only current members** of the room can call it. Former members' time is included
   (ADR-0005) without their identity (the shape — e.g. one "former members" row — is fixed
   in P3-05).
6. A timeline visual (who studied when) is **not** part of this; if needed it is discussed
   in the UI round of the room page.
7. **Roommates read only the active session** (task 047, K17, former OPEN_QUESTIONS #86):
   the roommate policy on `sessions` covers only rows with `ended_at is null`, and on
   `session_pauses` only the pauses of such a session. Finished sessions of others are
   never read by the client; statistics come from the function above.
   *Note (task 053-v2, R1 (a)):* the `sessions` roommate policy also covers a session for
   1 minute after it ends (`ended_at > now() - interval '1 minute'`), so that Realtime
   delivers the ending update to roommates (experiment E2: without it, nothing is
   delivered). The pauses policy is unchanged.
8. **Live shared time = overlaps among the currently active sessions only** (task 047, K18,
   former #87). The overlap of a running session with another member's **finished** study
   is added when the running session ends (an undercount while it runs, never an
   overcount).

## Alternatives considered

- **ADR-0005's MVP, raw sessions in the client** — sends roommates' full session rows;
  day boundaries would be computed in TS, against ADR-0036.
- **SQL returns clipped intervals, TS sums them** (proposed in the 046 plan) — still
  exposes when each member studied; the user chose minutes instead.

## Consequences

- One SQL core computes shared time for display and, in Phase 4, for "Better together"
  (ADR-0021, ADR-0024). The shared test cases of ADR-0029 run against it in pgTAP.
- TypeScript keeps only the live part: each member's running session since the range
  start, and the overlaps among running sessions (item 8). The sweep-line in TS works on
  active sessions only; the shared test cases still cover the SQL core.
- SECURITY.md §2.1 (full times of partly overlapping sessions visible) no longer applies:
  roommates see only the running session (item 7).
- **[not verified]**, checked in P3-04: whether Postgres Changes deliver the update that
  ends a session to roommates, now that the ended row is no longer readable by them. The
  client must stop showing "studying" either way (e.g. refetch on a delete/hidden event).
- DATABASE.md §7 rows "Member's time in a room", "Room total time", "Room shared time
  (display)" move from TS to SQL; ADR-0005's statement "Computed with a sweep-line … pure
  function in `domain/`" is replaced for display (the definition of shared time is
  unchanged).

## Open points

- None. (#86 and #87 were answered in task 047: items 7 and 8.)
