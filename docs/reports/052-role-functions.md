# 052 — P3-03 role functions

Status: done locally (task 052; plan in 052, Q1–Q7 accepted in 052-v2). Migration
`20261203203641_room_roles.sql` is **not pushed** to the hosted project (after
`room_functions`, K16).

## What was built

| Function | Permission | Errors, in check order |
| --- | --- | --- |
| `set_owner_role(p_room_id, p_user_id, p_is_owner)` → role | owner | `invalid_role` (before the lock), `not_room_member`, `not_room_owner`, `target_is_self`, `member_not_found`, `creator_protected` (demote only) |
| `step_down(p_room_id)` | owner | `not_room_member`, `not_room_owner`, `creator_must_hand_over` |
| `remove_member(p_room_id, p_user_id)` | owner | `not_room_member`, `not_room_owner`, `target_is_self`, `member_not_found`, `creator_protected` |
| `transfer_creator_role(p_room_id, p_user_id)` | creator-role holder | `not_room_member`, `not_room_creator`, `target_is_self`, `member_not_found` |
| `set_member_limit(p_room_id, p_member_limit)` → limit | owner | `invalid_member_limit` (before the lock), `not_room_member`, `not_room_owner`, `member_limit_below_count` |
| `delete_room(p_room_id)` | creator-role holder | `not_room_member`, `not_room_creator` |

- All are `security definer`, `search_path = ''`, executable by `authenticated` only, and
  take the **room lock** first. None adds a membership, so no user lock is needed.
- A room that does not exist gives the same `not_room_member` as a room the caller is not in.
- Private helpers: `open_role`, `lock_room_for_owner`, `lock_room_for_creator`,
  `check_target` (not executable by `authenticated` or `anon`).
- Decisions applied:
  - **Q1 (a):** `remove_member` regenerates the invite link.
  - **Q2:** no self-target, so `step_down` is the only way to give up your own role.
  - **Q3:** asking for the role someone already has is not an error and writes nothing.
  - **Q4:** the error name is `creator_protected`.
  - **Q5:** `set_member_limit` returns the new limit.
  - **Q6:** the limit may equal the member count.
  - **Q7:** `step_down` and `delete_room` are included.
- **Creator rule:** the deferred trigger of P3-01 stays the safety net at commit.
  - `transfer_creator_role` makes the receiver an owner first, then moves `creator_id`.
  - A mutation that skips the role update is caught by the trigger.
- **Access after removal:** it ends at commit. In the same transaction, pgTAP checks that the
  removed member:
  - reads no room, message, roommate profile or running session;
  - cannot write to the chat;
  - cannot use owner actions;
  - cannot use the old link.

  They still read their own closed row (K6). A new link that someone shares again still works;
  this is the accepted limitation in SECURITY §2.2.
- **Client:** the seven new error codes were added to `src/data/apiErrors.ts` with a test. They
  read "Something went wrong" until the P3-08 UI.

## Tests (all local)

- **pgTAP:**
  - `room_roles_test.sql` has 83 tests: every cell of the ADR-0014 permission table for the
    creator-role holder, owners, a member, an outsider and a former member, plus the target
    rules, the hand-over, the limit, deletion, access after removal and the creator rule.
  - `api_error_test` caller list: plus 6 public functions and 3 private helpers.
  - Whole suite: **788/788**.
- **Integration** (`tests/integration/roomRoles.test.ts`, 10 rounds each):
  - I5: two owners remove each other at once.
  - I6: a hand-over and a removal of the same member at once.
  - I7: lowering the limit while two people join.
  - I8: a removal while the removed member uses the old link.
  - Whole suite with the P3-02 races: **8/8**.
  - The shared RPC helpers moved to `tests/integration/rpc.ts`.
- **Other suites:**
  - Vitest **373/373**;
  - oxlint and `tsc -b` clean;
  - Playwright **20 passed, 1 skipped** (the CSP test runs only against the preview build);
  - `npm run build` and `check:bundle` pass (43 files).
- **SQL mutations:** 30 mutations, each applied inside a rolled-back transaction.
  - **28 killed.**
  - 2 survivors, both equivalent:
    - the `p_target is null` shortcut: `is_open_member` with a null target is already false;
    - the `m.role <> v_role` filter: rewriting the same value has no visible effect.
  - One real gap was found and closed: `open_role` without `left_at is null`. The new test is
    "a former owner who rejoined has no owner rights from the closed row".
- **Race mutation:** in the three functions, the room lock was replaced by an unlocked lookup
  and a `pg_sleep(0.3)` was added before the writes.
  - **I5, I6 and I7 failed**, as expected.
  - **I8 passed:** `join_room` locks the room through the token itself, so the outcome does not
    depend on the removal's lock.
  - The functions were restored from `pg_get_functiondef` and checked identical; no helper is
    left.
- The harness was fixed during the run: it first read only stdout, so it missed errors
  printed on stderr.

## Also in this task

- **P3-00** is postponed in the ROADMAP (task 051): the CLI download got stuck.
- **allowScripts:** `npm install-scripts approve esbuild workerd` wrote
  `"allowScripts": { "esbuild@0.28.2": true, "workerd@1.20261129.1": true }` into
  `package.json`. `npm install-scripts ls` now reports no unreviewed packages.
  `package-lock.json` is unchanged.
- **ROADMAP P3-08 note:** reconsider a confirmation for deleting the room.
- **Updated docs:**
  - DATABASE §5.5 rows and the `room_memberships` note;
  - SECURITY I3 and §2.2;
  - OPEN_QUESTIONS #48: partly decided; the ban record is still deferred.

## Not done

- Nothing was pushed to the hosted project.
- No UI (P3-08).
- No Realtime or Presence check of removal (P3-04).
