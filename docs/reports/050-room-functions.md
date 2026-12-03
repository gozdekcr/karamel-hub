# 050 — P3-02 Room and invite functions

Date: 2026-12-03 · Prompts: `050-room-functions-plan.md` (plan round), `050-room-functions-plan-v2.md`
(P1–P7 accepted, plus: one general error for every wrong token; the last-member note for
P3-06) · Status: **done locally**; migration not pushed to the hosted project.

## Decisions used

| # | Decision |
| --- | --- |
| P1 | `leave_room` (and `private.leave_room_as`) moved from P3-03 to P3-02 |
| P2 | Preview returns the name; the room id only to a current member |
| P3 | Joining again returns the room, no error, no new row |
| P4 | Per-user lock: the caller's `profiles` row `for update` |
| P5 | Integration suite `tests/integration/` in P3-02, run in CI |
| P6 | `room_full` before `room_limit_reached` |
| P7 | `leave_room` returns `'left'` or `'room_deleted'` |
| 050-v2 | A malformed, unknown, regenerated or deleted room's token → `invite_invalid`, always first |

## What was built

**Migration** `supabase/migrations/20261203133213_room_functions.sql`, applied to the local
database only.

- **API functions**, all security definer with an empty `search_path`, executable by
  `authenticated` only: `create_room`, `get_invite_room_name`, `join_room`,
  `regenerate_invite_link` and `leave_room`. Inputs, outputs and errors are in DATABASE.md §5.5.
- **Private helpers**, executable by nobody:
  - `new_invite_token`: 32 bytes from `gen_random_bytes`, base64url, 43 characters.
  - `lock_user`, `open_membership_count`, `is_open_member`, `room_by_token`, `lock_room_for_member`.
  - `leave_room_as`, which `delete_account` will reuse later (ADR-0026).
- **Lock order** is always user, then room.

**Other code:**

- **Error codes:** ten new codes in `src/data/apiErrors.ts`. Their texts come with the
  P3-06 UI.
- **Shared local-stack helper:** `tests/localStack.ts`. It reads `supabase status`, refuses
  any URL that is not loopback, and creates users through the admin API with English and
  UTC settings.
- **Integration suite:**
  - `vitest.integration.config.ts` and the script `npm run test:integration`.
  - `npm test` now excludes `tests/integration/**`.
  - A new CI step in the e2e job runs the suite.
- **E2E:** `e2e/rooms.spec.ts`.

**Docs:**

- DATABASE §5.5: the five rows, plus the locks and the deferred creator check.
- SECURITY §3.3: three rows ticked, one partly.
- ROADMAP:
  - P3-02, P3-03 and P3-04 rows moved and updated.
  - P3-06 note: the U5 text for the last member.
  - P5-11 note: the lint check suggested in task 049.
- CURRENT_STATE.

## Verified

- **pgTAP:** 15 files, **705 tests**, all pass. The new file `room_functions_test.sql` has
  66 tests with A as creator, B as member, C as outsider (later at the 10-room limit) and D
  as a former member. `api_error_test.sql` now lists the new callers.
- **SQL mutation check:** 38 mutants, each applied inside the test transaction. **36
  killed.** The two survivors are equivalent:
  - removing the token format check;
  - removing that check from both places.

  A malformed token matches no row and ends in the same `invite_invalid`, so the format
  check is a shortcut and changes no result. One more survivor, "closed memberships counted
  toward the 10-room limit", showed a real gap; it was closed with a new test (D creates 10
  rooms after leaving R1).
- **Integration** (`roomRaces.test.ts`, 4 tests, local stack):
  - Six simultaneous joins for two places, over 10 rounds: exactly 2 succeed and 4 get
    `room_full`.
  - A user in 9 rooms sends 3 joins and 2 creates at once, over 5 rounds: exactly 1
    succeeds.
  - The last two members leave at once: the room is never left without members.
  - A join and a regeneration at once: afterwards the old token never works.
- **Race mutation check:** each lock was removed and a `pg_sleep(0.3)` widened the window.
  **3/3 killed**: user lock, room lock on join, room lock on leave. The functions were
  restored afterwards and checked to be identical to the originals.
- **Two-user e2e:**
  - B has a running session, moved two hours back, and A's role can read it (asserted).
  - In the browser, A sees their own greeting, no strip, `25:00` and "Ready for your first
    session?".
  - A's own free session counts from `0:0x`, also after a reload.
  - **Mutation:** with the `user_id` filter removed from `getActiveSession`, the test
    fails, because A's timer showed B's session.
- **Client checks:** `tsc -b` clean; lint 0; Vitest **373/373**; Playwright **20 passed, 1
  skipped** (the CSP test, which runs only against the preview build).

## Not done / not verified

- Not pushed to the hosted project. K16 order: `session_edits`, `session_history`, `rooms`,
  then `room_functions`.
- The CI change (the integration step) has **not run in CI yet**. It runs on the next push.
- **Not detected by the tests:** removing the room lock in "join vs regenerate". The
  outcome is the same either way: the join sees the old or the new row. Only the ordering
  differs, and the tests cannot observe it.
- The race tests are probabilistic. Without the mutation's `pg_sleep`, a missing lock could
  pass by luck.
- `delete_account` (ADR-0026) is not built; it will reuse `private.leave_room_as`.
- No data layer or UI for rooms yet (P3-06).
- **Assumption, now confirmed locally:** admin-API user creation does not count toward the
  30-per-5-minutes limit. Each test user still signs in once, and those sign-ins do count.

## Found on the way

- In `immediate` constraint mode, the creator check fires after each statement inside a
  function. `create_room`, which inserts the room before its membership, would then fail
  halfway. The functions rely on the default deferred mode, which the API cannot change.
  The test fires the check at chosen points instead. This is noted in the migration and in
  DATABASE §5.5.
- Users created by the admin API get Turkish as their language (the trigger's fallback).
  The helper sets English, as the e2e texts are English.
