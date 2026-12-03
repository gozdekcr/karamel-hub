# 048 — P3-01 Rooms: database and RLS

Date: 2026-12-03 · Prompts: `048-rooms-database-plan.md` (plan round), `048-rooms-database-plan-v2.md`
(plan accepted, Q1–Q4) · Status: **done locally**; migration not pushed to the hosted project.

## Decisions used

| # | Decision | Source |
| --- | --- | --- |
| Q1 | "The creator-role holder is an open owner" is enforced in the database by deferred constraint triggers; a deleted room is skipped. "At most one holder" is `rooms.creator_id` itself (the user's choice in task 048-v2, instead of a partial unique index on owners, which would allow only one owner and contradict ADR-0014) | 048-v2 |
| Q2 | `left_at >= joined_at` (an empty interval is allowed) | 048-v2 |
| Q3 | Members read only the **open** memberships of their rooms, plus their own rows | 048-v2 |
| Q4 | A message's `user_id` defaults to `auth.uid()`; no insert grant on the column | 048-v2 |
| — | New members see the chat from before they joined (deliberate) | 048-v2 |
| — | `profiles`: through the API only `user_id`, `username`, `display_name`; `created_at` closed | 048-v2 (user's choice) |
| K15 | Two RLS helpers executable by `authenticated`, fixed by name in a test | 046-v2 |
| K17 | Roommates read only the active session and its pauses | 047 |

## What was built

**Migration** `supabase/migrations/20261203121506_rooms.sql`, applied to the local database only:

- **Tables:** `rooms`, `room_memberships`, `room_messages`, with the constraints of
  DATABASE.md §1.4 and §3: limit 1–20, name 1–50 after trimming, token 43 base64url
  characters and unique, role check, one open membership (partial unique index), interval
  exclusion, `left_at >= joined_at`, body 1–500 after trimming, server `created_at`.
  Indexes for open memberships by room and by user, and for chat pages.
- **Creator rule:** `private.check_room_creator()`, security definer, with two constraint
  triggers that are `deferrable initially deferred`. The error is `room_creator_not_owner`.
- **RLS helpers (K15):** `private.is_room_member(room_id)` and
  `private.shares_room_with(other_user)`. Both are security definer and stable, with an
  empty `search_path`, and count open memberships only.
- **Policies:** rooms, memberships and messages (read, and insert as self); roommates on
  `profiles`; the active session only on `sessions` and `session_pauses`. Nothing changed on
  `session_details`.
- **Grants:** select on the three tables; insert `(room_id, body)` on messages. The
  `profiles` table select grant became a column grant.

**Client fix (found while planning the migration):** two reads did not filter by user,
because until now RLS returned only the user's own rows. With roommates' rows readable,
they would have returned a roommate's active session in the user's own timer, and failed on
`.single()` for profiles. Fixed by adding `.eq('user_id', …)`:

- `src/data/timer/timer.ts`: `getActiveSession` and `hasAnySession`, with a local
  `currentUserId()`.
- `src/data/settings/settings.ts`: `getMySettings`.

The SQL functions that read `sessions` and `profiles` already filter by user.

## Verified

- **pgTAP, local:** 14 files, **639 tests pass**.
  - New: `rooms_rls_test.sql` (73 tests), with A creator, B member, C outsider, D former member.
  - Changed:
    - `whole_schema_security_test.sql`, 14 tests: the K15 allow-list, the helper attributes and a probe.
    - `sessions_test.sql`: self policies are checked apart from the roommate ones, and there is no roommate policy on `session_details`.
    - `api_error_test.sql`: the new caller.
    - `profiles_and_settings_test.sql` and `timer_functions_test.sql`: the K15 exception.
- **Mutation check:** 46 mutants, each applied inside the test transaction and rolled back.
  The mutants covered every constraint, the triggers, both helpers, every policy and the
  grants. **44 killed.** The two survivors are equivalent under the current grants:
  - Dropping `user_id = auth.uid()` from the message insert policy changes nothing,
    because the client cannot send `user_id`. The mutant that grants that column is
    killed.
  - Dropping `shares_room_with` from the pauses policy changes nothing, because its
    `exists` reads `sessions` under the caller's RLS, which already limits it to roommates'
    active sessions.

  Both conditions are kept as defense in depth.
- **Client:** `tsc -b` is clean; lint exits 0; Vitest **366/366**; Playwright e2e **19
  passed, 1 skipped**. The skipped test is the CSP check, which runs only against the
  preview build, as before.

## Not done / not verified

- Not pushed to the hosted project. Under K16 it goes after `session_edits` and
  `session_history`.
- No room functions (P3-02, P3-03) and no Realtime publication or Presence (P3-04).
- No unit tests for the two client fixes. e2e covers them only for a user without
  roommates: no e2e yet has two users in a room (comes with P3-02 and the admin-API users,
  K13).
- **Not verified:** whether Postgres Changes deliver a roommate's session-ending update
  under the active-only policy. This is checked in P3-04 (ADR-0039).
- The `room_memberships` UPDATE branch of the creator check reads both the old and the
  new `room_id`. No function moves a membership between rooms, so no test covers it.

## Contradictions found

- The 048-v2 text asked for a partial unique index on open **owners** ("at most one open
  owner"). That would allow only one owner per room, against ADR-0014. The user chose
  "one creator-role holder" (task 048-v2 question), which `rooms.creator_id` already
  guarantees.
- DATABASE §4 note 3 said members read former members' rows for clipping. That was replaced
  by Q3.
