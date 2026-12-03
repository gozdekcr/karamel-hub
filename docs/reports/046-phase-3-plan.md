# 046 — Phase 3 (Rooms) plan

Date: 2026-12-03 · Prompts: `046-phase-3-plan.md`, `-v2` · **Status: K1–K18 decided by the
user (K1–K16 in task 046-v2, K17–K18 in task 047; §0); ADR-0038 and ADR-0039 accepted in task 047.** No code, no migration. §1–§5 are
the original proposal; where §0 differs, §0 wins.

## 0. Decisions (task 046-v2)

| # | Decision | Status | Recorded in |
| --- | --- | --- | --- |
| K1 | Member limit 1–20, default 10 | Accepted | ADR-0038, DATABASE §1.4, §3 |
| K2 | Lowering below the member count is refused (`member_limit_below_count`) | Accepted | ADR-0038, DATABASE §5.5 |
| K3 | At most 10 open memberships per user (`room_limit_reached`), per-user lock | Accepted | ADR-0038, DATABASE §5.5 |
| K4 | No ordered ranking: online first, then by display name | Accepted | UI_UX §2.6; OPEN_QUESTIONS #27 answered |
| K5 | No cooperative room goal in Phase 3 (#26 stays open for later) | Accepted | OPEN_QUESTIONS #26 |
| K6 | A user can read their own membership rows (learns of removal through Realtime) | Accepted | DATABASE §4 |
| K7 | **Changed by the user:** SQL returns per-member minutes per day and in total and the room's shared time — **not intervals**; a timeline visual, if needed, is a UI-round topic | Accepted | ADR-0039, DATABASE §7 |
| K8 | Room statistics: Week / Month in the **viewer's** saved timezone | Accepted | ADR-0039, UI_UX §2.6 |
| K9 | Live session counted: SQL finished sessions only, the live part in TS with the server time (as personal statistics) | Accepted | ADR-0039 |
| K10 | "Team player" stays in Phase 4; Phase 3 functions do not call a reward check; Phase 4 reads membership history | Accepted | DATABASE §5.5 |
| K11 | **Message length limit in the database now: 1–500 characters** (was 1–1,000, #53); rate limit in P5-07 (ADR-0027 unchanged) | Accepted | DATABASE §1.4, §3; UI_UX §2.6; SECURITY X2; CURRENT_STATE |
| K12 | `/invite/<token>`; the token is removed from the address bar after it is read; ≥ 128 random bits (the existing 32 bytes = 256 bits, ADR-0027) and revocable (regenerate) | Accepted | UI_UX §3.2; SECURITY I4 |
| K13 | Multi-user e2e users created with the local Auth admin API — **local stack only** | Accepted | ROADMAP Phase 3 |
| K14 | CI starts Realtime | Accepted | ROADMAP P3-04 |
| K15 | `EXECUTE` for `authenticated` on the RLS helpers, on conditions: no parameter for the user being checked (the caller is always `auth.uid()`), only a boolean about the caller; the granted helpers fixed by name in a test; an exception in SECURITY §3.1 | Accepted | SECURITY §3.1, DATABASE §8 |
| K16 | Push `session_edits` and `session_history` this evening, before any Phase 3 migration | Accepted | CURRENT_STATE |
| — | Presence identity spoofing by a member: accepted limitation | Accepted | SECURITY T7, §2.6 |
| K17 | Roommates read only the **active** session and its pauses (task 047) | Accepted | ADR-0039 item 7, DATABASE §4 note 1, SECURITY R5, §2.1 (no longer applies) |
| K18 | Live shared time = overlaps among currently active sessions only (task 047) | Accepted | ADR-0039 item 8, DATABASE §7 |

Interpretations (confirmed by the user in task 047):

- **K11:** the prompt says "e.g. 500"; 500 is written into the documents.
- **K15:** "takes no user id" is read as: no parameter naming the user whose rights are
  checked. A helper may take the row's ids (a room id, or the other user's id in "do I
  share a room with this user?"), and the answer is always about `auth.uid()`.

Read for this plan: CLAUDE.md, CURRENT_STATE, ROADMAP (Phase 3), ADR-0004/0013 (superseded,
history only), ADR-0005, 0006, 0012, 0014, 0016, 0017, 0018, 0023, 0027, 0029, DATABASE
§1.4, §3, §4, §5.5, §6–§8, SECURITY §1–§3, UI_UX §2.5, §2.6, §2.10, §3.2, §4, §5,
GAMIFICATION (rooms rows), OPEN_QUESTIONS.

**State checked on the local database (2026-12-03):** no room tables; `profiles`,
`sessions`, `session_pauses` have **self-only** read policies; the `supabase_realtime`
publication is **empty**; no policy on `realtime.messages`; `jwt_expiry = 3600`.
**CI starts the local stack without Realtime** (`supabase start -x realtime,…` in
`.github/workflows/ci.yml`).

---

## 1. Tasks in order

Order: P3-00 → P3-01 → P3-02 → P3-03 → P3-04 → (P3-05 in parallel from P3-01) → P3-06 →
P3-07 → P3-08 → P3-09. Database first (P3-01 … P3-04), then screens.

| Task | What it does | Depends on | Migration |
| --- | --- | --- | --- |
| **P3-00** CLI update | Supabase CLI 3.3.0 → current (3.5.0 offered on 2026-12-03); read the changelog for `config.toml`, `db push`, `test db`; keep `--remote` for hosted steps | — | No. Pending `session_edits`/`session_history` pushes are better done **before** (with the CLI they were tested with) or right after with the new CLI; the user decides when |
| **P3-01** Rooms: database and RLS | Tables `rooms`, `room_memberships` (partial unique index for one open membership, interval exclusion, role check), `room_messages` (length, `created_at` forced). `private` helpers (`is_room_member`, `is_room_owner`, `shares_room_with`, `can_read_session` …). RLS: rooms (member), memberships (member, + self K6), messages (member read, member insert as self). Roommate policies on `profiles`, `sessions`, `session_pauses` (DATABASE §4 note 1). Indexes `room_memberships(room_id)`, `(user_id)` | P1 (sessions), P2 done | **Yes** |
| **P3-02** Room and invite functions | `create_room` (32-byte token, creator = owner), `get_invite_room_name`, `join_room` (room row `FOR UPDATE`, limit, already member, per-user room limit K3), `regenerate_invite_link`. Error codes via `raise_api_error`, same code for wrong token and deleted room (F7) | P3-01; K1, K3 | **Yes** |
| **P3-03** Role functions | `set_owner_role`, `step_down`, `remove_member`, `transfer_creator_role`, `leave_room` (creator must name a successor; last member deletes the room), `delete_room`, `set_member_limit` (K1, K2). Every rule of ADR-0014's permission table | P3-01, P3-02 | **Yes** |
| **P3-04** Realtime | Policies on `realtime.messages`: Presence only (`extension = 'presence'`), listen and track, topic `room:<uuid>` of a room the caller currently belongs to; no Broadcast policy. Publication: `sessions`, `session_pauses`, `room_messages`, `room_memberships` (DATABASE §6). `data/rooms` subscriptions that update the TanStack Query cache | P3-01 | **Yes** (policies + publication) |
| **P3-05** Room statistics logic | `domain/rooms`: clip to membership intervals, per-member and room total, sweep-line shared time; the shared test-case file `tests/shared-cases/` (ADR-0029). With K7 = B also a SQL function that returns clipped intervals | P3-01 | No (A) / **Yes** (K7 = B) |
| **P3-06** Rooms list and invite flow | Rooms page, Create room dialog, `/invite/<token>` route (K12) with the token kept through sign-in/sign-up and first login, confirmation, errors (invalid, full, room limit) | P3-02 | No |
| **P3-07** Room page | Members with presence, studying + elapsed (active session row), role badges; time (week/month: per member, total, shared, K8); chat; invite link (copy) | P3-04, P3-05 | No |
| **P3-08** Room settings panel | Owner and creator actions, regenerate link, member limit, hand over, delete, leave (last-member warning, creator picks a successor) | P3-03, P3-07 | No |
| **P3-09** Home "My rooms" | Card: each room with who is online and who is studying; empty state | P3-04, P3-06 | No |

Migrations: P3-01 … P3-04 (and P3-05 if K7 = B). All local first; hosted push by the user
after a dump (ADR-0030), together or one by one (the user's choice).

---

## 2. Visibility: what a room member sees about another member

"Roommate" = someone **currently** in a room with the viewer (DATABASE §4).

| Data about member X | A current roommate | Mechanism |
| --- | --- | --- |
| Username, display name | **Sees** (current members only) | RLS on `profiles`: self or `private.shares_room_with(auth.uid(), user_id)` |
| Former member's name | **Never** ("Former member") | Same policy: no current shared room → no row |
| Online / offline | **Sees**, per room | Presence on the private channel `room:<id>`; RLS on `realtime.messages` (member of that room) |
| Studying now + elapsed time (start of the running session, its pauses) | **Sees** | RLS on `sessions` and `session_pauses`: the **active** session of a current roommate only (K17); Postgres Changes deliver rows only to readers allowed by RLS |
| Times of X's finished sessions | **Never** (since K17) | RLS: no roommate policy for finished rows |
| X's study minutes in this room (per day, total) and the room's shared time | **Sees** | SQL function for current members only (ADR-0039); clipped to membership intervals; no session times |
| Former member's running session | **Never** | RLS: X must be a current member |
| Mode (Pomodoro/free), course, task | **Never** | `session_details` is self-only (ADR-0016); not published |
| Courses, tasks | **Never** | `courses`, `tasks` self-only |
| Goals, timezone, language | **Never** | `user_settings` self-only |
| Heartbeats | **Never** | `heartbeats` self-only and not published (ADR-0016) |
| Email, auth data | **Never** | Lives in `auth.users`, not exposed; `profiles` has only username and display name (pgTAP fixes its columns) |
| Coins, cats, items, achievements | **Never** (first version, #55) | Self-only RLS |
| X's other rooms (names, members) | **Never** | `rooms`, `room_memberships` readable only by members of that room |
| X's personal totals, streak | **Never**. Only X's minutes **in this room** (clipped to the shared membership) | No function returns another user's personal statistics |
| X's membership history in this room (joined/left, role) | **Sees** | RLS on `room_memberships` (room member; former members' rows included for clipping) |
| Chat messages, whole history | **Sees** | RLS on `room_messages` (current member) |
| Invite link | **Sees** (ADR-0023) | RLS on `rooms` (current member) |

Non-members and former members see none of the room rows above. A removed member loses
table access at once; only Presence can continue until the JWT expires (§3, T5).

---

## 3. Threats and measures

| Threat | Measure | Where | Status |
| --- | --- | --- | --- |
| **Guessing an invite token** | 32 random bytes (`extensions.gen_random_bytes`), base64url → 43 characters; unique index | `create_room`, `regenerate_invite_link` | Decided (ADR-0027) |
| **Learning something from errors** | Wrong token, deleted room → the same code (`invite_invalid`); "full" only for a valid token; "already a member" goes to the room | `get_invite_room_name`, `join_room` | Decided (F7) |
| **Leaked link** (shared further, history, screenshot) | Owners regenerate (old token stops at once); member limit; remove member. Token out of the address bar after reading + no referrer (headers already send `no-referrer`) — 🚀, or now (K12) | P3-02, P3-06 | Decided; K12 |
| **Revoking a link** | `regenerate_invite_link` replaces the token in one update; `join_room` compares with the current token inside the locked row, so a join racing a regeneration sees one or the other | P3-02 | Decided |
| **Removed member rejoins** with a re-shared link | Deferred (#48, P5-07): accepted limitation for friends | — | Accepted (SECURITY §2.2) |
| **Race on the member limit** | `join_room` locks the room row (`FOR UPDATE`), counts open memberships, inserts; the partial unique index stops a double join by one user. Per-user room limit (K3): lock per user (`pg_advisory_xact_lock` on the user id, or `FOR UPDATE` on the profile row) | P3-02 | Decided (F5); K3 lock |
| **Race between join and leave/delete** | Every role function locks the room row first, in the same order, so join/leave/remove/delete serialize per room | P3-02, P3-03 | Proposal (rule for the migrations) |
| **Access after leaving/removal** | Database: every policy and function checks an **open** membership (`left_at is null`), so reads stop at once. Realtime Postgres Changes follow RLS per change. Presence: cached until JWT expiry (≤ 1 h), accepted. Client: the user learns of the removal from their own membership row (K6) and leaves the channel and the page | P3-01, P3-04, P3-07 | Decided + K6 |
| **Handing over the creator role** | `transfer_creator_role` and `leave_room`: caller holds the role; target is a current member; target becomes owner; one update of `rooms.creator_id` under the room lock. Nobody can remove or demote the holder (`remove_member`, `set_owner_role`). A test checks that after every function the holder is a current owner | P3-03 | Decided (ADR-0014, F6) |
| **Owner fights** (owner removes owners) | Allowed by ADR-0014 except for the creator-role holder; the holder can always demote/remove others | P3-03 | Decided |
| **Unauthorized subscription to a Realtime channel** | Public access off (done, P1-03b); channels `private: true`; policies on `realtime.messages` for `presence` only, both select (listen) and insert (track), topic must be `room:<id>` of an open membership; no Broadcast policy → refused | P3-04 | Decided (ADR-0017, T1–T3) |
| **Presence spoofing** inside a room (a member tracks a key or payload of another member) | Honest clients track only their own `auth.uid()` as the key; the UI ignores payload names; the key itself is client-chosen, so a modified client can make another member look online. Friends: accepted (task 046-v2, SECURITY T7, §2.6) | P3-04 | Accepted limitation |
| **Postgres Changes leaking rows** | Only the four tables of DATABASE §6 are published; `session_details`, `heartbeats` never; RLS per subscriber | P3-04 | Decided (T4) |
| **Chat abuse**: script injection | Rendered as text; no `dangerouslySetInnerHTML` (test exists) | P3-07 | Decided (X1) |
| **Chat abuse**: impersonation, backdating | Insert `WITH CHECK (user_id = auth.uid() and current member)`; `created_at` forced by a trigger; no update/delete policy (#54) | P3-01 | Decided (R7) |
| **Chat flooding / row limits (F-8)** | Friends: no rate limit (ADR-0027). Options in K11. Length 1–1,000 checked in the database | P3-01 | K11 |
| **Room / membership spam** (S3) | Member-limit upper bound (K1) and per-user room limit (K3) | P3-02 | K1, K3 |
| **Seeing a session's full times outside a shared interval** | Accepted (SECURITY §2.1), or closed by K7 = B | P3-01/05 | K7 |
| **Recursive RLS on `room_memberships`** | Helpers in `private`, `security definer`, `search_path = ''`, not executable by anyone but used in policies (they need `EXECUTE` for `authenticated` to be callable from policies — see K15) | P3-01 | K15 |

---

## 4. How the multi-user tests are written

**pgTAP (P3-01 … P3-04)** — as in `session_history_test.sql`:

- Fixture users inserted into `auth.users` with fixed UUIDs: **A** (creator), **B**
  (member), **C** (outsider), **D** (former member: membership closed in the fixture).
  Rooms and memberships inserted directly as `postgres` for table tests; through the
  functions for function tests.
- Acting as a user: `set local role authenticated` +
  `set_config('request.jwt.claims', '{"sub": "<uuid>", "role": "authenticated"}', true)`;
  switch users inside one transaction; `rollback` at the end.
- One file per area: `rooms_rls_test.sql` (every row of SECURITY §3.2 for rooms,
  memberships, messages, profiles/sessions/pauses roommate rules, both sides of each
  boundary), `room_functions_test.sql` (join, invite, errors), `room_roles_test.sql` (one
  test per cell of ADR-0014's permission table, plus "holder is always a current owner"
  after every function), `realtime_policies_test.sql`.
- **Realtime policies in pgTAP:** `realtime.topic()` reads the setting `realtime.topic`;
  set it with `set_config('realtime.topic', 'room:<id>', true)` and test `select`/`insert`
  on `realtime.messages` with `extension = 'presence'` and `'broadcast'` for A, C and D.
  **[not verified]** that the local Realtime version uses exactly this setting name —
  check on the local stack at the start of P3-04.
- **Parallel joins** cannot run in one pgTAP transaction. Options: (1) a test script with
  two `psql` sessions started together (`dblink` is not installed), or (2) a supabase-js
  integration test that fires N `join_room` calls at once against a room with one free
  place and expects exactly one success. Recommend (2), in the integration suite below.
- The same mutation check as tasks 042/044 for every role rule.

**Integration tests (supabase-js, ADR-0018)** — new `tests/integration/` with its own
Vitest config, run against the local stack (`npm run test:integration`):

- Users created through the local Auth API; three clients signed in as A, B, C.
- Time-only visibility: B reads A's sessions but `session_details` returns nothing; C
  reads nothing.
- Realtime: B subscribes to Postgres Changes on `sessions` and joins Presence on
  `room:<id>`; A starts a session → B receives it within a timeout; C's subscription
  receives nothing and C's private-channel join is refused.
- Parallel joins (above).
- Needs Realtime in the local stack: **CI must start it** (K14).

**e2e (Playwright, P3-06 … P3-09)** — two browser contexts in one test:

- `const a = await browser.newContext(); const b = await browser.newContext()`, each with
  its own page, signed in as a different user; A creates a room and copies the invite
  link, B opens it, confirms, both pages show each other; A starts the timer → B sees
  "studying" within a few seconds; chat both ways; A removes B → B's page shows "You are no
  longer a member".
- Users: the local Auth sign-up limit is 30 per 5 minutes; Phase 3 adds two or three
  users per test. K13.

---

## 5. Points not decided (for the user)

**K1 — Member-limit upper bound (#13).** Options: (a) 10, (b) **20**, (c) 50, (d) none.
Recommend **(b) 20**, with a default of 10 in the create form. Free plan: 200 concurrent
Realtime connections in total; friend rooms are small. `CHECK (member_limit between 1 and
20)` plus the same in Zod.

**K2 — Lowering the limit below the member count (#14).** (a) **Refuse** with
`member_limit_below_count`; (b) allow, only new joins are blocked. Recommend **(a)**: the
invariant "a room never exceeds its limit" stays true and the UI can show the minimum.

**K3 — Per-user room limit (#15).** (a) **10 open memberships per user** (created rooms
included); (b) 20; (c) none until Phase 5. Hard ceiling: 100 channels per connection
(ADR-0017). Recommend **(a)**, error `room_limit_reached`, checked in `create_room` and
`join_room` under a per-user lock.

**K4 — Ranking (#27).** (a) **No ordered ranking**: members listed online first, then by
display name; time shown per member without order; (b) sorted by time. Recommend **(a)**
(already proposed in OPEN_QUESTIONS).

**K5 — Cooperative weekly room goal (#26).** (a) **Not in Phase 3**, keep in
OPEN_QUESTIONS for later; (b) add a task. Recommend **(a)**: Phase 3 is large already.

**K6 — How a removed/leaving user learns it.** `room_memberships` is readable only by
current members, so the removed user cannot receive the update of their own row. (a)
**Also let a user read their own membership rows** (policy `self or room member`); the
Postgres Changes update of `left_at` reaches them; (b) the client finds out on the next
failed query. Recommend **(a)**: no extra data leaks (own rows only).

**K7 — How room statistics read sessions.** (a) ADR-0005's MVP: the client reads
roommates' `sessions` and `session_pauses` through RLS for the range and clips in
`domain/`; (b) **a SQL function `get_room_intervals(room_id, from, to)`** returns each
member's study intervals already clipped to their membership intervals and to the range
(range bounds in the viewer's timezone, ADR-0036 style); TS does totals and the
sweep-line. Recommend **(b)**: range bounds come from SQL like every other day value
(ADR-0036), the raw row problem of SECURITY §2.1 disappears for statistics, and fewer rows
travel. The roommate RLS on `sessions` stays for the live "studying" status. ADR-0005
already allows moving the calculation to SQL; no ADR change for (b), but DATABASE §7 is
updated.

**K8 — Room statistics range and timezone.** (a) **Week / Month with ‹ ›, like
Statistics, in the viewer's saved timezone**; (b) fixed "this week" only. Recommend
**(a)**, reusing `RangeBar` from the statistics feature through `shared/ui` (a feature may
not import another feature).

**K9 — Room total includes the live session.** (a) **Yes**, like personal statistics
(today's live part added in TS); (b) finished sessions only. Recommend **(a)** for the
current range only.

**K10 — "Team player" achievement (Phase 4) and rooms created now.** ADR-0021 says
`create_room`/`join_room` run the `rooms_joined` check, which does not exist until Phase
4. (a) **Phase 3 functions do not call it; Phase 4's check reads membership history**, so
rooms joined in Phase 3 still count; (b) add an empty hook now. Recommend **(a)**.

**K11 — Chat flood and row limits (F-8).** (a) Nothing now (ADR-0027: no rate limits for
friends; S9 row limits in P5-07); (b) **a cheap trigger: at most 30 messages per user per
room per minute** (`room_message_rate_limited`); (c) a total-rows cap per room. Recommend
**(a)** to stay inside ADR-0027, with the insert path designed so (b) can be added in
P5-07 without a client change. If the user prefers (b) now, it changes ADR-0027 item 4 →
a new ADR.

**K12 — Invite URL shape and token in the address bar.** (a) **`/invite/<token>`**, and
the page removes the token from the address bar (`history.replaceState`) after reading it
into `sessionStorage` — now, not 🚀; (b) the same without removal (🚀 later); (c) a
fragment `/invite#<token>`. Recommend **(a)**: one line of code, closes SECURITY I4 early.
The `no-referrer` header is already sent.

**K13 — Users in multi-user e2e tests.** (a) Sign up through the UI as now (risk of the
30-per-5-min limit on reruns); (b) **create users with the local Auth admin API** in a test
helper, using the local secret key from `supabase status` (test code only, outside `src/`,
never in the bundle); (c) raise `sign_in_sign_ups` in the local `config.toml`. Recommend
**(b)** for room tests; keep one UI sign-up test (`auth.spec.ts`).

**K14 — Realtime in CI.** CI starts the stack with `-x realtime`. (a) **Start Realtime in
the CI job** that runs the database and e2e tests (slower start); (b) run Realtime tests
only locally. Recommend **(a)**: the acceptance criterion "two users see each other
within a few seconds" must be checked automatically.

**K15 — `EXECUTE` on RLS helpers.** Policies call helpers as the querying role, so
`private.is_room_member` etc. need `EXECUTE` for `authenticated` (they are `security
definer` and return only booleans about the caller). SECURITY §3.1 says "no function in
`private` is executable by `authenticated`" (tested). (a) **Grant `EXECUTE` on the RLS
helpers only, list them by name in the test, and change the checklist wording**; (b) put
the logic inline in policies (risks recursive RLS on `room_memberships`, R12). Recommend
**(a)**. **[not verified]** whether a `security definer` helper called from a policy needs
the caller's `EXECUTE` — check in P3-01; if not needed, nothing changes.

**K16 — Pending hosted pushes before Phase 3 migrations.** `session_edits` and
`session_history` are local only. (a) **Push them before P3-01** (after the dump), so
Phase 3 migrations stack on a hosted state that matches local; (b) push everything at the
end of Phase 3. Recommend **(a)**: smaller pushes, easier to roll forward.

**K17 (decided in task 047: (a)) — Roommate read only for the active session (new, task 046-v2).** With K7, room
statistics no longer need roommates' finished session rows; the client needs only the
active session (and its pauses) for "studying for 1 h 12 min" and the live part (K9).
(a) **Roommate read policy only for rows with `ended_at is null`** (and the pauses of such
a session); the accepted limitation SECURITY §2.1 disappears; (b) keep DATABASE §4 note 1
(overlapping sessions). Recommend **(a)**: least data, and Phase 4 "Better together" runs
in SQL anyway. Effect: when a session ends, its row leaves the roommate's view (Postgres
Changes deliver the update only if the new row is readable **[not verified]**; the client
then refetches the room statistics, so this needs checking in P3-04).

**K18 (decided in task 047: (a)) — Live shared time (new, task 046-v2).** SQL counts finished sessions only (K9) and
returns no intervals (K7). While A's session runs, the client knows the other members'
**active** sessions but not their **finished** study of today, so an overlap like "B studied
10:30–11:00, A has been studying since 10:00" is not visible live. (a) **Live shared time =
overlaps among currently active sessions only**; the rest appears when A's session ends
(an undercount while it runs, never an overcount); (b) for shared time only, SQL also
counts active sessions up to the server's `now()` (an exception to K9 for this value);
(c) SQL returns, for today only, the finished intervals overlapping the active sessions.
Recommend **(a)**: simplest, keeps K7 and K9 as decided.

Already decided and not reopened: removal block (#48, Phase 5), JWT 1 hour, private
channels, time-only visibility, invite link visible to all members, deletion without
confirmation or notification, no Broadcast, "former member" label.

---

## 6. First task proposal

**P3-00 (CLI update)** as a short task, after K16 (a) — push `session_edits` and
`session_history` with the CLI they were tested with, then update the CLI and run the
whole suite. Then **P3-01** with a plan round first (table SQL shape, helper list, the
policy matrix as tests), because every later task depends on its RLS and K6, K7, K15 shape
it.
