# 066 — Phase 4 (Karamel) plan

Date: 2026-12-06 · Prompt: `066-phase-4-plan.md` · **Status: proposal; K1–K16 wait for the
user's decision.** No code, no migration, no ADR change.

Read for this plan: CLAUDE.md, CURRENT_STATE, ROADMAP (overview, Phase 3, Phase 4),
GAMIFICATION, OPEN_QUESTIONS, WORKFLOW, assets README, ADR-0008, 0020, 0021, 0024, 0028,
DATABASE (Conventions, §1.5, §1.6, §3 "Rewards and shop", §4, §5.1–§5.4, §5.7, §5.8, §6,
§7, §8), SECURITY §1 (R8, R9, F5) and §3.3, UI_UX §1, §2.2, §2.7, §2.8, §3.3, §4, §5.
Checked in code: the return types of `end_session` (`public.sessions`), `create_room` and
`join_room` (`uuid`), `delete_session` (`void`); `private.room_study_ranges` reads every
membership row of the room, open and closed; `room_memberships` and `room_messages` are
deleted with their room (`on delete cascade`); `public/art/` holds `karamel.png` and the 13
item images; the art has not changed since it was added (git log), so the assets README's
Known issues are still open.

Labels: **[doc]** = stated in a document or ADR; **[code]** = checked in the repo;
**[proposal]** = my proposal, not decided.

---

## 1. Phase 4 tasks in order

| Task | What it does | Depends on | Migration |
| --- | --- | --- | --- |
| **P4-01** Placement tool | `tools/` script that measures, from the PNGs, Karamel's landmarks (`eye_x`, `eye_y`, `eye_distance` = d, `skull_top_y`) and each hood's face opening (`opening_center_x/y`, `opening_width`), and prints the values for the catalog migration. The width factors and offsets are already in the assets README | The art fixes (assets README "Known issues", K10); a PNG decoder (K11) | **No** (outputs values) |
| **P4-02** Catalog | `cats`, `items`, `achievements` with placement columns and every `CHECK` of DATABASE §3; rows of ADR-0028 and DATABASE §1.5; read-only for users, readable by `authenticated` | P4-01 (the placement columns are `NOT NULL`) | **Yes** |
| **P4-03** Ledger and grants | `coin_transactions` (kinds, per-kind `CHECK`s, partial unique indexes), `user_cats`, `user_items`, `user_achievements`, `cat_equipment` (composite FKs, self-write RLS); `private.handle_new_user` also grants `karamel`; balance function (K15) | P4-02 | **Yes** |
| **P4-04** Session coins | `end_session` and `add_manual_session` write `session_reward`; `edit_session` and `delete_session` write `session_correction` (K1); `*_local` wrappers inherit it; shared cases `minutes ÷ 2` (Vitest + generated pgTAP, ADR-0029) | P4-03 | **Yes** (`create or replace` of the session functions) |
| **P4-05** Reward check | `private.check_rewards(user)` reading the catalog: cat unlock types (tested, unused), the 4 achievement condition types; "Better together" on the P3-05 core; called by the session functions, `create_room`, `join_room`; roommate re-check (K4) | P4-03, P4-04; P3-05 core | **Yes** |
| **P4-06** One-time backfill | `session_reward` for every finished session without ledger entries, `karamel` for every user, reward check for every user (K6) | P4-04, P4-05 | **Yes** (data migration) |
| **P4-07** Shop and placement logic | `buy_item` with a per-user lock; `domain/placement` (pure TS) | P4-03 (P4-06 for real balances); P4-01 values for the tests | **Yes** (`buy_item`) |
| **P4-08** Karamel screen | Dressing + shop on one screen (UI_UX §2.7), preview, "X more minutes", unequip by clicking again | P4-07 | **No** if equipping stays a direct write (decided, DATABASE §4, §5.4) |
| **P4-09** Rewards in the UI | Dressed Karamel in the menu, coin badge, live coins on the timer, session summary with coins and celebrations, achievements screen, Home strip | P4-04, P4-05, P4-07; K3, K12, K15 | **Probably yes**: progress function (K15) and/or a new `end_session` result (K3) |

Hosted pushes: see K8. Every push keeps the backup rule (ADR-0030) and `--remote`.

---

## 2. Coin rules

### 2.1 Earning (decided, ADR-0021)

- Per finished session: `floor(minutes ÷ 2)`, `minutes` = whole minutes of
  (`ended_at − started_at − pauses`) = `floor(seconds ÷ 120)`. Pomodoro and free equal; a
  running session earns nothing until it ends. Per session, not per day: a session over
  midnight earns once.
- Entry `session_reward` only when the amount is not 0 (`CHECK (amount <> 0)`).

### 2.2 What each session function writes

The invariant (ADR-0021, DATABASE §3): **for every session id, the sum of its ledger
entries = `floor(minutes ÷ 2)` of its current duration (0 after delete).**

| Function | Ledger write | Reward check |
| --- | --- | --- |
| `end_session` | `session_reward` of `floor(min ÷ 2)` if ≠ 0 | caller + roommates' "Better together" (K4) |
| `add_manual_session` (+ `_local`) | `session_reward` of `floor(min ÷ 2)` if ≠ 0 | caller + roommates (K4) |
| `edit_session` (+ `_local`) | `session_correction` = target − **current sum** if ≠ 0 (K1) | caller + roommates (K4) |
| `delete_session` | `session_correction` = − current sum if ≠ 0; the session is deleted; `session_id` has no FK, so the rows stay | none (nothing can grow); grants stay |
| Course/task change only (direct `session_details` update) | none | none |

Worked example (GAMIFICATION §3): 120 min → +60; edit to 30 → −45; edit to 100 → +35;
delete → −50; sum 0.

The "refund" asked in the prompt is this correction entry: there is no separate refund
kind. A session that ended with 0 coins and is later lengthened gets a
`session_correction` (not a second `session_reward`), so the `session_reward` unique index
is never in the way.

### 2.3 Backfill (P4-06, decided in ROADMAP; details K6–K8)

- Finished sessions recorded before Phase 4 get a `session_reward` of `floor(min ÷ 2)`.
  [proposal] Only sessions **with no ledger entry yet**, so sessions ended after P4-04 is
  live are not paid twice (the partial unique index would also stop it).
- Running sessions are skipped; they are paid by the new `end_session`.
- `karamel` for every existing user (`on conflict do nothing`).
- The reward check for every user: achievements earned before Phase 4 are granted once.
- Known gap [code]: memberships and messages of a **deleted** room are deleted with it, so
  "Team player" and "Better together" cannot be backfilled for rooms that no longer exist.
  [proposal] Accept: the rooms of the friend group are few and young.

### 2.4 Ledger consistency and "the balance is never written by the client"

- No balance column (ADR-0008); balance = `sum(amount)` of the user's rows (K15).
- `coin_transactions`, `user_cats`, `user_items`, `user_achievements`: `select` granted to
  `authenticated` with a self-only policy; **no `insert/update/delete` grant and no write
  policy**. Only `security definer` functions write them (DATABASE §4, SECURITY R8).
- The functions that take a user id (`check_rewards`, backfill, grant helpers) live in
  `private`, with `EXECUTE` revoked from `PUBLIC`, `anon`, `authenticated`; the API
  functions take no user argument (caller = `auth.uid()`). Both fixed in
  `whole_schema_security_test.sql`.
- Per-kind `CHECK`s: `session_reward` ⇒ `session_id` set, `amount > 0`;
  `session_correction` ⇒ `session_id` set; `achievement` ⇒ `achievement_key` set,
  `amount > 0`; `purchase` ⇒ `item_key` set, `amount < 0`; other references null.
- pgTAP: the invariant after end, manual add, every edit and delete; sums over the whole
  ledger equal the sum of session targets + achievements − purchases.

---

## 3. Shop and accessories

### 3.1 Catalog in the database (ADR-0024, ADR-0028, DATABASE §1.5)

Loaded by a migration (not `seed.sql`), read-only for users, readable by every signed-in
user. Changes are new migrations; held rows are never deleted (`on delete restrict`).

| Slot | Key | Tier | Price | Placement type | Width factor | Offset |
| --- | --- | --- | --- | --- | --- | --- |
| head | `red-gingham-bow` | easy | 50 | bow | 1.3 | 0.10 |
| head | `pink-visor` | easy | 50 | hat | 2.3 | −0.40 |
| head | `yellow-bucket-hat` | easy | 50 | hat | 2.5 | −0.30 |
| head | `denim-cap` | medium | 150 | hat | 2.3 | −0.30 |
| head | `plaid-beret` | medium | 150 | hat | 2.4 | −0.55 |
| head | `plaid-bucket-hat` | medium | 200 | hat | 2.7 | −0.30 |
| head | `frog-hood` | hard | 300 | hood | 2.2 | 0.12 |
| head | `bunny-hood` | hard | 300 | hood | 2.2 | 0.12 |
| head | `strawberry-bonnet` | hard | 350 | hood | 2.2 | 0.15 |
| head | `sunflower-bonnet` | hard | 400 | hood | 2.2 | 0.12 |
| neck | `red-gingham-bandana` | easy | 50 | neck | 1.6 | −0.08 |
| neck | `bear-plaid-bandana` | easy | 50 | neck | 1.8 | −0.08 |
| neck | `lace-collar` | medium | 250 | neck | 1.9 | −0.12 |

Total 2,350 (head 2,000, neck 350) = 78 h 20 min at 30/h, ~70 h 50 min with all 225
achievement coins. Eyes slot exists, no item.

### 3.2 Purchase: `buy_item(p_item_key)` (DATABASE §5.4)

One transaction, in this order [proposal for codes]:

1. `not_signed_in`.
2. **Per-user lock** (K2), so two purchases of one user run one after the other.
3. `item_not_found` (unknown key).
4. `item_already_owned` (checked before the balance, so the message is the useful one).
5. `balance_negative` if balance < 0; `insufficient_coins` if balance < price (ADR-0021).
6. Insert `user_items` + `purchase` entry of `−price` (the price read from the catalog
   now; the ledger keeps it if prices change later).

| Case | What stops it |
| --- | --- |
| Not enough coins / negative balance | Step 5, under the lock |
| Same item twice (two tabs, double click, replay) | The lock serialises; the second sees `item_already_owned`; behind that the PK `user_items(user_id, item_key)` and the partial unique index on `coin_transactions(user_id, item_key) where kind = 'purchase'` |
| Two different items at once, balance enough for only one | The lock: the second reads the balance after the first committed → `insufficient_coins` |
| Purchase while an edit lowers the balance | Only if the session functions take the same lock (K2) |

pgTAP: each code; the lock tested in the integration suite with two parallel calls (as the
member-limit race of P3-02).

### 3.3 Dressing (decided)

- `cat_equipment` PK `(user_id, cat_key, slot)`: one item per slot per cat. Equipping is a
  direct `insert … on conflict update` / `delete` (self RLS, `WITH CHECK user_id =
  auth.uid()`); composite FKs make sure the cat and the item are the user's and the item is
  in its own slot (SECURITY R9). Unequip = delete the row (click the worn item again, #72).
- Preview of a not-owned item is client-only, never saved.

### 3.4 Automatic placement (assets README, ADR-0028)

All sizes in **d** = horizontal distance between the eye centres of the cat image.
Items are centred horizontally on `ex`; neck items drawn first, head items on top.

| Type | Width | Vertical anchor |
| --- | --- | --- |
| hood | the face opening's width = factor·d (so scale = factor·d ÷ `opening_width`) | opening centre at `ey + offset·d` |
| hat | item width = factor·d | item bottom edge at `ey + offset·d` |
| bow | item width = factor·d | item centre at `skull_top + offset·d` |
| neck | item width = factor·d | item top edge at `chin + offset·d`, chin = `ey + 0.70·d` |

- Landmarks and hood openings are measured once by the P4-01 tool and stored in the catalog
  (`real`). Placement is computed in `domain/placement` (TS, display-only, ADR-0024):
  input = cat landmarks + item placement row + item image size (K9); output = left, top,
  width in cat-image pixels; rendered in a box with ~140 px headroom per 512 px of cat.
- For hoods, x is aligned so the opening's centre (not the image centre) sits on `ex`
  [proposal; the README only says "horizontally centred on `ex`"].
- Vitest per type with Karamel's measured values; one Playwright screenshot check of all
  13 items (saved in `.screenshots/`).

### 3.5 Images from `public/art/`

- Served as static assets at `/art/cats/<key>.png`, `/art/items/<slot>/<key>.png`; the URL
  is derived from the catalog row, never stored (keys never change, assets README).
- CSP: same origin, so `img-src 'self'` already covers it [assumption: not re-checked in
  the CSP generator for this plan].
- Not covered by the MIT license (assets README); nothing to change.
- [proposal] Cloudflare caches unhashed file names; if an image is replaced later, a
  `?v=` suffix from the catalog or a renamed file avoids stale art. Not needed now.

---

## 4. Achievements

| Key | Condition (exact, [proposal] where marked) | Coins | Checked when |
| --- | --- | --- | --- |
| `first_step` | Some **finished session** (manual and edited included) with **≥ 25 whole study minutes in that single session** (`session_minutes`, 25). Daily totals do not count | 20 | session end / manual add / edit |
| `team_player` | The user has **≥ 1 membership row** (open or closed) in any existing room; creating a room counts (`rooms_joined`, 1) | 30 | `create_room`, `join_room` |
| `better_together` | In **one** room: whole minutes of (the user's study ranges ∩ the union of every **other** member's study ranges) ≥ 60, all time, finished sessions only, each clipped to its own membership intervals (`room_shared_minutes`, 60). Others include former members [proposal, K4] | 50 | session end / manual add / edit of the user **or** of a roommate (K4) |
| `marathon` | Some finished session with **≥ 180 whole study minutes** in that single session (`session_minutes`, 180) | 50 | session end / manual add / edit |
| `star_of_the_week` | Some Monday–Sunday week, in the user's **current** timezone, with **≥ 600 minutes**, summing the SQL daily minutes of the week (K5); finished sessions only | 75 | session end / manual add / edit |

**"Better together" on the P3-05 core [code]:** `private.room_study_ranges(room, from, to)`
already returns, per user, their finished study (pauses removed) clipped to their
membership intervals in the room. The achievement needs a different reduction than
`private.shared_ranges` (which is "≥ 2 people", possibly without the user):
`me ∩ range_agg(others)` → `private.multirange_seconds` → `floor(÷ 60)`. Range
`(-infinity, now())` or the first membership → now [proposal]. The shared-cases file
(`tests/shared-cases/room-shared-time.json`) gets cases for "one user vs the others"
(a third person studying with the other only does not count for me).

**Idempotency (ADR-0008, DATABASE §3, §5.3):**

- `insert into user_achievements … on conflict do nothing returning` — the `achievement`
  ledger entry is written **only if that insert returned a row**, in the same transaction.
- Behind it: PK `user_achievements(user_id, achievement_key)` and the partial unique index
  `coin_transactions(user_id, achievement_key) where kind = 'achievement'`. Two concurrent
  checks: the second insert waits for the first and then does nothing.
- Never taken back: no function deletes `user_achievements` or `achievement` entries; an
  edit that breaks the condition only writes session corrections.
- Running the check (or the backfill) twice grants nothing more — pgTAP.

---

## 5. Threats

| # | Threat | Measure | Test |
| --- | --- | --- | --- |
| G1 | Two tabs end the same session → double `session_reward` | `end_session` locks the active session (`for update`) [code]; the second call gets `no_active_session`; partial unique index on `session_reward` | pgTAP + integration (parallel) |
| G2 | Two concurrent edits of one session → corrections computed from stale data | Session row lock (`private.lock_finished_session`) [code]; correction = target − **current sum** (K1), so even a wrong past entry heals | pgTAP sequence; integration parallel edits |
| G3 | Edit vs delete of the same session in parallel | Same lock; the second finds `session_not_found` | integration |
| G4 | Purchase races (same item, or two items beyond the balance) | Per-user lock + PK + purchase unique index | integration parallel `buy_item` |
| G5 | Purchase passes while a parallel edit pushes the balance below 0 | K2: the session functions take the same per-user lock for the caller | integration |
| G6 | Achievement granted twice (caller and roommate checks at once; replays) | PK + partial unique + `returning` guard | pgTAP; integration two users ending together |
| G7 | Deadlock between two users' end_session re-checking each other | Achievement grants for **other** users take no per-user lock (they only add coins, which cannot break "no buying while negative") [proposal, part of K2] | integration two users ending together |
| G8 | Backfill pays sessions twice, or overlaps with live rewards | Only sessions without ledger rows; `on conflict do nothing`; pushed with P4-04 (K8) | pgTAP: run twice |
| G9 | Direct writes to the ledger or grants; RPC to the private reward functions with another user's id | No write grants/policies; `private` not exposed and no `EXECUTE` | whole-schema pgTAP (lists fixed by name) |
| G10 | Reading another user's balance, ledger, items, cats, achievements, equipment | Self-only RLS on all six tables; balance function without a user parameter (K15); the tables stay out of the Realtime publication (DATABASE §6) | pgTAP per table (SECURITY §3.2), publication list test |
| G11 | `cat_equipment` pointing at someone else's cat or item | `WITH CHECK user_id = auth.uid()` + composite FKs [doc, R9] | pgTAP |
| G12 | Catalog tampering (price 0, own item) | Select-only grant; `CHECK price > 0` | pgTAP |
| G13 | Manual sessions far in the past to farm coins | Not a threat by policy ("Cheating not a design goal", coins private). K14 | — |
| G14 | Error codes revealing other users' data | Same code for a missing and another's item/session (SECURITY F7 pattern) | pgTAP |

### 5.1 Visibility to a roommate

| Data | Roommate sees? | Enforced by |
| --- | --- | --- |
| Display name, username | Yes | RLS on `profiles` (P3-01) |
| Online / studying, running session's start and pauses | Yes | Presence policies; RLS on `sessions`, `session_pauses` (active only, K17 of Phase 3) |
| Time in the room, room total, shared time (minutes) | Yes | `get_room_stats` (SQL, ADR-0039) |
| Courses, tasks, mode | Never | Owner-only tables (ADR-0006, ADR-0016) |
| Coins, balance, ledger | **No** | Self-only RLS; no user parameter; not in Realtime |
| Owned items, equipped items, **dressed Karamel** | **No** (first version, #55, CURRENT_STATE "Gamification visibility") — K12 | Self-only RLS on `user_items`, `cat_equipment`; the room page draws no cats |
| Achievements (earned or progress) | **No** | Self-only RLS on `user_achievements`; progress function caller-only |
| That they received "Better together" because of me | No | The grant is invisible to the caller (UI_UX §3.3) |
| Catalog (items, prices) | Yes, like every signed-in user | Not personal data |

---

## 6. Undecided points (K1–K16)

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| **K1** | How is an edit's correction computed? | (a) target − current ledger sum of the session; (b) new coins − old coins (from the old duration) | **(a)**: one rule for edit and delete, self-healing, no need to know the old duration |
| **K2** | Which functions take the per-user ledger lock? | (a) only `buy_item` (as documented); (b) `buy_item` and every session function for its **caller** (end, manual add, edit, delete); grants to other users take no lock | **(b)**: keeps "no buying while negative" exact (G5); (b)'s exception avoids deadlocks (G7) |
| **K3** | How does the summary card get the coins and new achievements? | (a) `end_session` returns a new type (session + `coins` + `new_achievements`); needs drop/create and a frontend deployed with it; (b) `end_session` unchanged, the client then reads the session's ledger rows and achievements earned since; (c) a new `finish_session` beside the old one | **(a)** with K8's order (push and deploy together); the old frontend breaks only for the minutes between the push and the deploy. If that window must be zero: (c) |
| **K4** | "Better together": who is re-checked, and who counts as "someone else"? | (a) as documented: the caller + the caller's **current** roommates; (b) the caller + everyone with a membership row (open or closed) in the caller's rooms; former members count as "someone else" in both | **(b)**, former members counted (as room shared time, ADR-0005): with (a), a member who left before the other ended never gets it until their own next session |
| **K5** | "Star of the week": what is summed? | (a) the 7 SQL daily minutes (each day rounded down); (b) the week's seconds, then rounded down | **(a)**: equals the week total on the Statistics screen, so "600 min" there ⇔ the achievement |
| **K6** | Backfill details | (a) logic in a `private` function, called by the migration and kept (testable, idempotent); `earned_at`/`created_at` = migration time; (b) inline SQL in the migration, historical dates | **(a)**: a migration runs once and pgTAP runs after it, so only a function can be tested with fixture data; historical dates are complicated (Star of the week) and not shown anywhere important |
| **K7** | How does a user learn about backfilled coins and achievements? | (a) nothing special: balance and achievements simply appear; (b) a one-time Home card "Karamel arrived: X coins from your past study" (needs a "seen" flag in `user_settings`, a migration); (c) celebrations for each backfilled achievement | **(a)** for the friend group; (b) can come with P4-09's UI round if wanted |
| **K8** | Hosted push and deploy order | (a) one push per task; (b) P4-02…P4-06 developed locally, pushed **together** in one push, then P4-07…P4-09, then the frontend deploy | **(b)**: with (a), P4-04 alone would pay new sessions while older ones wait for the backfill; one backup and one push for the risky part |
| **K9** | Item image sizes for placement | (a) stored in the catalog (`image_width`, `image_height`, measured by P4-01); (b) read from the loaded `<img>` at runtime | **(a)**: placement is a pure function, testable in Vitest, no layout jump; an additive column change of DATABASE §1.5 (ADR-0028 unchanged in substance) |
| **K10** | The art Known issues (pink-visor ear shapes, strawberry-bonnet ties over neck items, yellow-bucket-hat transparent inside) | (a) the user fixes all three before P4-01 (ROADMAP); (b) fix pink-visor and yellow-bucket-hat, accept the strawberry ties (neck is drawn first, so the ties cover the bandana — looks natural); (c) proceed now, re-measure later | **(b)**; it is the user's step (the art was generated with Gemini). P4-01 only measures Karamel and the 4 hoods, so the two hats do not block P4-01 itself, only the final look |
| **K11** | PNG decoding in the P4-01 tool | (a) `pngjs` as a dev dependency (small, pure JS); (b) `sharp` (native binaries); (c) a browser canvas through Playwright | **(a)** |
| **K12** | Is the dressed Karamel visible to roommates? | (a) no, as decided (#55); (b) yes, a small avatar on the room page: a roommate policy on `cat_equipment` (equipment only, no coins), a new ADR superseding the visibility rule | **(a)** in Phase 4; (b) noted as an open question for later (it would be a nice motivation, but changes an accepted rule) |
| **K13** | A roommate's session end may grant me "Better together" while my app is open | (a) shows on my next refetch only; (b) when the room channel receives a roommate's session with `ended_at` set (already delivered, P3-07), invalidate my achievements and balance queries; (c) add `user_achievements` to the Realtime publication | **(b)**: no new publication, no quota cost |
| **K14** | Coins from manual sessions far in the past | (a) accept (cheating not a goal, coins private) and write it in SECURITY §2; (b) refuse manual sessions before the account's creation | **(a)** |
| **K15** | Balance and achievement progress | (a) functions `get_balance()` and `get_achievement_progress()` (per achievement the best value so far: best session minutes, rooms count, best room shared minutes, best week minutes), caller only; (b) a `security_invoker` balance view and progress in TS | **(a)**: week minutes are day-grouped (ADR-0036: SQL only), shared minutes need the private core; one pattern like `get_streak` |
| **K16** | First task | (a) P4-01 (ROADMAP order); (b) start with the ledger (P4-03…) and leave P4-01/P4-02 for later | **(a)**, see §7 |

---

## 7. First task proposal

**P4-01 Placement tool**, after K10 and K11 are decided:

- `tools/measure-art.mjs` (name [proposal]): Karamel's eye blobs → `ex`, `ey`, `d`; skull
  top in the column `x = ex`; the 4 hoods' largest fully enclosed transparent area →
  opening centre and width; image sizes (K9). Prints a table and the SQL `values` for
  P4-02.
- Pure measuring functions in a module with Vitest on small synthetic images (no real art
  needed in unit tests).
- Report: the measured values; a visual check of all 13 items on Karamel saved in
  `.screenshots/` (temporary script deleted).
- No migration, no hosted step, no UI text.

Why first: P4-02 cannot insert items without these values (the columns are `NOT NULL`),
it touches nothing on the hosted database, and it surfaces art problems before the
catalog freezes the numbers.

---

## 8. Contradictions and ambiguities found

1. **CURRENT_STATE, "Where the app runs"** still says the hosted project has 7 migrations
   and P2-01 is applied locally only; the header (task 064) says 19 are pushed. Stale row.
2. **DATABASE §6** says grant tables change "only by the user's own actions"; "Better
   together" can be granted by a roommate's `end_session` (DATABASE §5.1 step 5). → K13.
3. **DATABASE §5.1 step 5** re-checks only **current** roommates, while "Better together"
   counts time with former members too. → K4.
4. **ROADMAP P4-01 tests** "values compared with the README's prototype": the README has
   no landmark or hood-opening values, only factors and offsets; there is nothing to
   compare except a visual check.
5. **GAMIFICATION §7** says placement is re-implemented "Phase 1"; the assets README says
   "Phase 1" too; it is P4-01/P4-07 in the ROADMAP.
6. **WORKFLOW "Phases"** says "Phase 2 in progress".
7. **Assets README** says items are "horizontally centred on `ex`"; for a hood, it is
   unclear whether the image or its opening is centred (§3.4, my proposal: the opening).

None of these blocks the plan; 1, 5 and 6 are wording fixes I can make when you decide.

## 9. Suggestions (out of scope)

- A small coin history ("+25 session · −50 bow") on the Karamel screen — the ledger already
  has it.
- Dressed Karamel in rooms (K12 (b)) as a later open question.
- Retry P3-00 (Supabase CLI update) before Phase 4 migrations start, on another network.
