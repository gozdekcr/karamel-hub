# ADR-0036: Daily study minutes have one source, in SQL

- **Status:** Accepted (by the user in task 034-v2, 2026-12-02)
- **Date:** 2026-12-02
- **Partially supersedes ADR-0024** (its "charts are display-only, done in TypeScript"
  item, for values grouped by day).

## Context

ADR-0024 puts calculations that affect rewards in SQL and display-only calculations in
TypeScript. DATABASE.md §7 therefore had **daily minutes** twice: in SQL for the streak
(ADR-0022) and later achievements, and in TypeScript for charts, the study calendar and
goal rings.

Both copies must split sessions and pauses at **midnight in the user's saved timezone**
(`user_settings.timezone`, ADR-0010), which may differ from the browser's, with daylight
saving changes. The project has no TypeScript date/time-zone library. If the two copies
drift, the calendar can show 25 minutes for a day that the streak does not count.
Raised in the Phase 2 planning (task 033, K1); the user chose one source in SQL (task
033-v2).

## Decision

- **Every value that groups study time by the user's day** (or by a week or month built
  from days) comes from **SQL**: per-day minutes for charts, the study calendar, goal
  rings, "goal met", and the streak. TypeScript does not split sessions at midnight.
- **Rounding** (task 033-v2, K2): within a day, the study **seconds** of all finished
  sessions are summed, then rounded **down** to whole minutes. Coins stay per session
  (`floor(minutes ÷ 2)`, ADR-0021). Week and month totals are sums of daily minutes.
- **Finished sessions only** (task 033-v2, K3): the SQL values count finished sessions.
  The streak changes when a session ends.
- **The live session:** TypeScript adds the **today part of the active session** for
  display (rings, today's calendar cell). SQL also gives today's date and the instant
  today started in the user's timezone, and today's study seconds, so TypeScript computes
  `floor((today's seconds + live seconds since max(started_at, today's start) − pauses) ÷ 60)`
  without its own timezone arithmetic. The live seconds use the clock corrected by the
  `server_time()` offset, as the timer does since Phase 1 (task 034-v2; P2-05).
- **Functions** (accepted in task 033-v2): the core functions live in the non-exposed
  schema **`private`** and take a `user_id` (Phase 4's reward check and roommate checks
  need them for other users). `EXECUTE` on them is revoked from `PUBLIC`, `anon` and
  `authenticated`, tested with pgTAP. Thin **`public` wrappers** use `auth.uid()` and are
  granted to `authenticated` only. Names and signatures are fixed in P2-01.
- **Per-course totals** for a range also need day boundaries, so they come from SQL too;
  the function's shape is decided with the Statistics screen (P2-04, round 1) and built in
  its round 2.
- Mapping minutes to calendar tones, chart drawing and "goal met" comparisons stay in
  TypeScript (`domain/stats`).

## Alternatives considered

- **Two copies (SQL and TypeScript) with shared test cases** (ADR-0029 pattern) — keeps
  ADR-0024 as it is, but needs time-zone arithmetic in the browser (a library or
  hand-written `Intl` helpers) and a second implementation to keep in step.
- **Daily aggregates stored in a table** — fast to read, but a counter that edits must keep
  in sync (ADR-0003, ADR-0005 avoid counters).

## Consequences

- One rule, one implementation: the calendar, the rings and the streak always agree.
- Statistics need a database call; ranges should be bounded (a limit is set in P2-01).
- A session that is still running is not in the SQL values; only its today part is added
  by TypeScript. Earlier days of a session that has run past midnight appear after it ends.
- When the day changes while the app is open, the client must fetch again (today's date
  and start come from SQL).
- Per-course totals of a range are rounded per course, so they can differ by less than a
  minute per course from the sum of daily minutes; the UI does not present them as parts
  that must add up exactly.
- DATABASE.md §7, ARCHITECTURE.md §4 and ROADMAP (P2-01, P2-02, P2-04) follow this ADR.

## Open points

- None. P2-01 (task 034) fixed the names and the range limit: `get_daily_minutes` (at most
  366 days), `get_streak`, `get_today`, core functions `private.daily_study_seconds` and
  `private.streak` (DATABASE.md §5.7). The per-course function's shape is decided in P2-04.
