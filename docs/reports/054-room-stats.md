# 054 — P3-05 Room statistics

Status: done locally (task 054).
- The plan was presented in 054; S1–S7 were accepted in 054-v2, with S2 set to 42 days.
- Migration `20261204201142_room_stats.sql` is **not pushed** to the hosted project; it goes
  after `realtime` (K16).

## What was built

- **SQL** (DATABASE §5.8):
  - `public.get_room_stats(p_room_id, p_from, p_to)` returns, per day in the caller's
    timezone:
    - `member` rows (current members, by `user_id`);
    - one `former` row for all former members, without identity;
    - a `shared` row.
  - Zero rows are left out, and no interval or timestamp is returned (K7).
  - Errors, in order: `not_signed_in`, `invalid_date_range`, `date_range_too_long` (more than
    42 days), `not_room_member`.
  - Private core, shared with "Better together" in Phase 4: `private.room_study_ranges`,
    `private.shared_ranges` and `private.multirange_seconds`.
- **TypeScript** (`src/domain/rooms/`):
  - `studySpans` and `sharedMs`: the sweep-line definition of shared time.
  - `roomTotals`: range totals = the sum of daily minutes, with today's minutes recomputed
    from SQL seconds plus the live part (S5 (a), K18).
- **Shared cases** (ADR-0029):
  - `tests/shared-cases/room-shared-time.json` holds 13 cases.
  - Vitest reads the file directly.
  - `tools/gen-shared-cases.mjs` generates `supabase/tests/room_shared_time_cases_test.sql`.
  - `npm run gen:shared-cases` writes the file; a new CI step runs the generator with
    `--check`.
- **Docs:**
  - DATABASE §5.8 (new) and §7;
  - UI_UX §2.6: seeing the room's time from before joining is deliberate; the 42-day range;
  - ROADMAP and CURRENT_STATE.

## Tests (all local)

- **pgTAP:** **873/873**.
  - `room_stats_test.sql` has 35 tests: four members, three former members (one with an
    empty interval) and an outsider.
  - Hand-computed day lines cover:
    - membership clipping (before joining, after leaving, between two intervals);
    - pauses, range edges, Istanbul and Berlin midnights;
    - both 2026 Berlin daylight-saving days (23 h and 25 h);
    - the 135 s day giving 2 minutes;
    - running sessions excluded;
    - the same seconds for two viewers in different timezones;
    - refusals and grants;
    - the private core, including the "Better together" shape.
  - Generated shared-case file: 13 tests.
- **Vitest:** **397/397**; `domain/rooms` has 24 tests.
- **Other checks:** integration **16/16**; Playwright **20 passed, 1 skipped**; oxlint and
  `tsc -b` clean; build and `check:bundle` pass.
- **SQL mutations:** **16/17 killed**. The survivor is equivalent: counting each pair in both
  orders gives the same union.
  - At first, the "running sessions counted" mutation survived because it was set up
    incompletely: the range prefilter still excluded open sessions. After the prefilter was
    changed too, it was killed.
- **TypeScript mutations:** **13/14 killed**. The survivor is equivalent: the event order at
  one instant does not matter, because a zero-length overlap adds nothing. That tie-break was
  removed from the code. The files were restored and checked identical; the temporary scripts
  were removed.

## Notes

- **S7:** when an account is deleted, its sessions are deleted, so past room totals shrink
  (ADR-0026, as decided).
- **Live part (S5 (a)):** the part before midnight of a session that is still running
  appears only when it ends, as in personal statistics.
- The client data call (`data/`) for `get_room_stats` and its error codes come with P3-07,
  the room page.

## Not done

- Nothing was pushed to the hosted project, and CI was not observed.
