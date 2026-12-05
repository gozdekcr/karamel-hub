# Roadmap (Phase 1+)

Last updated: 2026-12-02 · **Status: approved by the user (task 012-v2); changed in task 013-v2 (hosted from Phase 1, public launch in Phase 5); Phase 2 decisions of task 033-v2 added (2026-12-02)**

The **phase order** was decided by the user in task 012 (it resolves OPEN_QUESTIONS #12),
and the roadmap was approved in task 012-v2. The tasks inside each phase are Claude's
breakdown; each task is meant to be **one Claude
Code round** (one prompt, one report). Every task follows [WORKFLOW.md](WORKFLOW.md): the
prompt is saved, a report is written, and the user commits.

The design documents are the source for every task: [DATABASE.md](DATABASE.md),
[SECURITY.md](SECURITY.md), [GAMIFICATION.md](GAMIFICATION.md), [UI_UX.md](UI_UX.md),
[ARCHITECTURE.md](ARCHITECTURE.md) and the ADRs. This roadmap adds no product rules.

## Contents

- [Overview](#overview)
- [Definition of done (every task)](#definition-of-done-every-task)
- [Phase 1 — Core](#phase-1--core)
- [Phase 2 — Tracking](#phase-2--tracking)
- [Phase 3 — Rooms](#phase-3--rooms)
- [Phase 4 — Karamel](#phase-4--karamel)
- [Phase 5 — Polish and public launch](#phase-5--polish-and-public-launch)
- [Later (after Phase 5)](#later-after-phase-5)
- [Phase 0 end check](#phase-0-end-check)

## Overview

```mermaid
flowchart LR
    P1["Phase 1<br/>Core"] --> P2["Phase 2<br/>Tracking"]
    P2 --> P3["Phase 3<br/>Rooms"]
    P3 --> P4["Phase 4<br/>Karamel"]
    P4 --> P5["Phase 5<br/>Polish + public launch"]
    P5 --> L["Later"]
```

| Phase | In one line | Tasks |
| --- | --- | --- |
| 1 Core | Setup and checks, hosted project, auth, layout, courses and tasks, sessions and the timer, deployment for the friend group | 15 |
| 2 Tracking | Daily minutes and streak in SQL, statistics, goals, Home cards, session history and editing; general error helper | 8 |
| 3 Rooms | Rooms, roles, invite links, Realtime, room statistics, chat, room settings | 9 |
| 4 Karamel | Catalog, ledger and rewards, one-time backfill, shop and dressing, placement, achievements | 9 |
| 5 Polish + public launch | First login, notifications, heartbeat, accessibility; SMTP and email confirmation, 🚀 security items, privacy review, public launch | 10 |

**The user uses the app from Phase 1 on** (task 012-v2). So data from Phase 1 is real:
migrations must keep existing data, and the database holding it is never reset. **A hosted
Supabase project is used from Phase 1 and friends can use the app from Phase 1** (task 013,
ADR-0030), with **new sign-ups closed** once the friends have signed up; the app opens to
the public in Phase 5 with email-confirmed sign-up (ADR-0031). Hosted setup and deployment
are therefore in Phase 1 (P1-03b, P1-14; #79, accepted in task 013-v2). Sessions recorded
before Phase 4 get their coins and achievements from a **one-time backfill** in Phase 4
(P4-06).

## Definition of done (every task)

From [WORKFLOW.md](WORKFLOW.md), applied to every task below:

- Domain logic has unit tests (**Vitest**); critical flows have end-to-end tests
  (**Playwright**).
- Typecheck and tests pass, and the report says how this was checked.
- No hardcoded UI text; **TR and EN keys** exist (ADR-0010).
- **RLS policies exist for every new table**; database rules have **pgTAP** tests
  (ADR-0018, SECURITY.md §3).
- `CURRENT_STATE.md` and related ADRs are updated.
- From P1-03b on: before each `db push` to the hosted project, its data is dumped with
  `npm run db:backup` to the git-ignored `backups/` (ADR-0030). Migrations keep data; the hosted database is never reset.
- The user commits; Claude only suggests the message (CLAUDE.md).

---

## Phase 1 — Core

**Goal:** a signed-in user can manage courses and tasks and study with a Pomodoro or free
timer; sessions are stored correctly.

**Scope:** start-of-Phase-1 checks; project scaffold; local Supabase; hosted Supabase
project; profiles and settings; sign-in and sign-up; app layout; courses and tasks;
sessions, pauses and details; timer (Pomodoro 25/5 and free); basic settings (username, display name,
language, timezone); deployment to Cloudflare for the friend group.

**Out of scope:** statistics, goals, streak (Phase 2); session editing and manual sessions
(Phase 2); rooms and roommate visibility (Phase 3); coins, rewards, Karamel dressing
(Phase 4); browser notifications, heartbeat, first-login flow (Phase 5); public launch,
custom SMTP and email confirmation (Phase 5, ADR-0031).

**Relies on:** ADR-0001, 0002, 0003, 0009, 0010, 0011, 0015, 0016, 0018, 0019, 0025,
0027, 0029, 0030, 0031; UI_UX.md §1, §2.1–§2.3, §2.9, §3.3, §6; DATABASE.md §1.1–§1.3,
§3, §5.1; SECURITY.md §3.4.

**Dependencies:** OPEN_QUESTIONS #41 (Node.js version) and #78 (where the app runs with
real data) were answered in task P1-01 (ADR-0030: Node 26; hosted project from Phase 1).
Also decided in task 013-v2: Nunito as the only font (#80, #81), Cloudflare Workers (#9),
roadmap changes (#79). Creating the hosted project, the Cloudflare account and each
deployment needs the user's explicit permission; the user creates the accounts.

| Task | What | Tests |
| --- | --- | --- |
| **P1-01** Start checks | User decides the Node.js version (#41). Check on the local stack: `btree_gist` and `pgcrypto` available; whether `supabase test db` reads `supabase/tests/`; new key format (`sb_publishable_…`); Fredoka and Nunito cover Turkish characters (ç ğ ı İ ö ş ü) and have tabular digits. Report only; ADRs updated where an assumption changes | — (report with evidence) |
| **P1-02** Scaffold | Vite + React + TypeScript; folders of ADR-0029; import-rule lint; Vitest and Playwright configs; TanStack Query provider; React Router (declarative); i18next with TR/EN namespaces; `.env.example`, `*.local` ignored; Nunito self-hosted (the only font, UI_UX.md §6.3); art moved from `docs/assets/` to `public/art/` | Typecheck, one Vitest and one Playwright smoke test |
| **P1-03** Database base | `supabase init`; first migration: extensions, non-exposed schema for helpers, default `EXECUTE` revoked from `PUBLIC` and `anon` (ADR-0027) | pgTAP: every exposed table has RLS; no function executable by `PUBLIC`/`anon` |
| **P1-03b** Hosted project | The user creates the hosted Supabase project (free plan) following Claude's steps; `supabase link`; P1-03's migration pushed; SECURITY.md §3.4 hosted settings (Realtime public access off, email confirmation off, JWT 1 hour, new keys only); backup with `supabase db dump --data-only` to a git-ignored folder, tested (#79); the "close new sign-ups" step written down and located in the dashboard (the user does it after friends sign up, see P1-14; ADR-0031) | `btree_gist` and `pgcrypto` on the hosted project; §3.4 hosted checks; the dump runs and contains the expected tables |
| **P1-04** Profiles and settings | `profiles` (username and display name, ADR-0033), `user_settings` (goal columns included, unused until Phase 2), creation at sign-up by an `auth.users` trigger, RLS, `is_username_available` | pgTAP: self-only settings; profile readable by self; username rules; creation at sign-up |
| **P1-05** Sign-in and sign-up | Auth screens; username asked at sign-up with a live availability check, sent with timezone and language as sign-up metadata (ADR-0033); route guard; sign-out; Playwright added to the CI workflow (task 015-v3) | Playwright: sign up, sign in, sign out; the CI run includes them |
| **P1-06** App shell | Left menu (static Karamel image; dressing comes in Phase 4), timer-strip slot, palette and type tokens, shared cards, buttons, rings (UI_UX.md §6) | Vitest for any helper; visual check in the report |
| **P1-07** Courses and tasks: database | `courses`, `tasks`, RLS (#49) | pgTAP: self-only access; foreign keys |
| **P1-08** Courses and tasks: screen | Add, rename, archive courses; add, edit, mark tasks done; Zod validation | Playwright: add a course and a task, mark it done |
| **P1-09** Sessions: database | `sessions`, `session_pauses`, `session_details`; one-active and no-overlap constraints; pause constraints; self-only RLS (roommate policies in Phase 3) | pgTAP: constraints, `23P01`, RLS |
| **P1-10** Timer functions | `start_session`, `pause_session` (with `at` for Pomodoro), `resume_session`, `end_session` (no rewards yet) | pgTAP: `auth.uid()` checks, server time, double end, `at` validation |
| **P1-11** Timer logic | `domain/timer`: elapsed time from `started_at` and pauses; Pomodoro phases 25/5; server-time offset; live coin display deferred to Phase 4 | Vitest: phases, pauses, clock offset |
| **P1-12** Timer UI | Timer card (minimal Home), timer strip on other pages, mode choice, optional course/task, Pomodoro break and "Continue" (#68), in-page phase change only | Playwright: start, pause, resume, stop; Pomodoro phase (with a fake clock) |
| **P1-13** Settings (basic) | Username, display name, language, timezone (UI_UX.md §2.9) | Playwright: change language; Vitest/Zod for limits |
| **P1-14** Deployment for the friend group | Cloudflare Workers with static assets (ADR-0030): Wrangler config with the SPA fallback, build with the hosted URL and publishable key; the bundle split so no chunk is over Vite's 500 kB hint (656 kB in task 020: lazy-loaded pages); the user creates the Cloudflare account; deployment with the user's permission; all migrations pushed (backup first); the URL shared with friends only; the user closes new sign-ups once friends have signed up (ADR-0031) | SECURITY.md §3.4 bundle check (no secret key); no build warning about chunk size; smoke test on the deployed app: sign up (the first hosted sign-up of P1-05, task 020-v2), sign in, run a session; after closing, a new sign-up is refused |

**Acceptance criteria:**

- All start checks are reported with evidence; any failed assumption is raised with the
  user before P1-02.
- A new user can sign up, sign in, add courses and tasks, run a Pomodoro and a free
  session, pause and resume, and stop; the session is stored with server times.
- A second active session or an overlapping session is refused by the database.
- Another user cannot read any of the user's rows (pgTAP).
- The app runs on Cloudflare with the hosted project; the SECURITY.md §3.4 checks pass on
  the hosted project; the backup command is tested; new sign-ups are closed after the
  friends have signed up.
- The definition of done holds for every task.

**Status (task 033-v2, 2026-12-02):** Phase 1 is complete. Sign-ups are closed and a new
sign-up was checked to be refused. The friends' sign-up window (ADR-0035, DEPLOYMENT.md §6)
is opened when needed; it is not an open step (task 045).

---

## Phase 2 — Tracking

**Goal:** the user sees their progress and can fix their history.

**Scope:** daily minutes and streak in SQL; personal statistics and charts; goals; Home
rings, study calendar and today's tasks; session history with editing, manual sessions and
deleting.

**Out of scope:** coin corrections on edits (Phase 4); room statistics (Phase 3);
achievements (Phase 4).

**Relies on:** ADR-0003, 0005 (personal parts), 0007, 0010, 0011, 0015, 0022, 0024, 0025;
DATABASE.md §5.2, §7; UI_UX.md §2.2, §2.4, §6.2; GAMIFICATION.md §4.

**Dependencies:** Phase 1 (complete, task 033-v2; the friends' sign-up window is opened
when needed, DEPLOYMENT.md §6, task 045). Planned in task 033: decisions K1–K9 accepted in task
033-v2 (K1 as ADR-0036, accepted in task 034-v2). Two independent tracks:
P2-01 → P2-02 → P2-03 → P2-04 → P2-05, and P2-06 → P2-07. P2-08 (small, task 034-v3)
is best done before P2-06.

| Task | What | Tests |
| --- | --- | --- |
| **P2-01** Daily minutes and streak (SQL) | Functions: daily minutes in the user's timezone with midnight split, finished sessions only, seconds of a day summed then rounded down (K2, K3); current and longest streak (≥ 25 min, 1 forgiven day per Monday–Sunday week only while a streak is running, today not missed until it ends); today's date, start instant and seconds for the live part (ADR-0036). Core functions in `private` with a `user_id` argument, `public` wrappers with `auth.uid()` (DATABASE.md §5.7). **Migration** | pgTAP with every streak example in GAMIFICATION.md §4 and the K2 rounding example; DST and timezone cases; `EXECUTE` on the `private` functions refused for `PUBLIC`, `anon` and `authenticated`; wrappers refused without `auth.uid()` and granted to `authenticated` only |
| **P2-02** Statistics logic | `domain/stats`: week/month totals summed from SQL daily minutes, today's live part (ADR-0036: no midnight split in TS), goal met, calendar tone mapping, streak-ring progress; `data/stats`: Zod schemas, calls and query hooks for `get_daily_minutes`, `get_streak`, `get_today` (ADR-0034). No UI. **Done in task 035.** Refetching at `day_ends_at` was done in task 038-v2 (P2-05). (Refreshing `['stats']` when a session ends and moving the active-session and clock-offset hooks to `data/` were done in task 037-v4, P2-04.) | Vitest |
| **P2-03** Goals | Daily and weekly goals in Settings (optional, clearable), entered as hours + minutes and stored as minutes; upper bounds daily ≤ 1,440, weekly ≤ 10,080 (K4). **Migration** (replaces the goal checks). **Done locally in task 036** (migration `goal_bounds`, pushed — task 064) | pgTAP: bounds; Vitest/Zod for the limits; Playwright: set and clear a goal |
| **P2-04** Statistics screen | **Two rounds** (K6): round 1 is a screen proposal (ranges and navigation, chart types, sessions without a course, archived courses) for the user to accept; round 2 builds it. **Round 1 done** (task 037; decisions D1–D10 in task 037-v2, UI_UX.md §2.4). Weekly and monthly views, daily bar chart as hand-written SVG with a table equivalent (ADR-0037, no chart library), per-course list, goal progress, live part of today. Per-course totals from `get_course_minutes` (**migration** in round 2, ADR-0036, DATABASE.md §7). **Round 2 done locally in task 037-v4** (migration `course_minutes`, pushed — task 064; also took from P2-05 the move of the active-session/clock hooks to `data/timer` and the `['stats']` refresh when a session ends; D11 added) | Playwright: charts render with seeded sessions |
| **P2-05** Home cards | Goal rings (streak ring = today's progress to 25 min, #70; fills live, shows a ✓ once today passes 25 min, while the streak number changes when the session ends, K3; today's live seconds are computed with the clock corrected by the `server_time()` offset, as in Phase 1, on top of `get_today`, task 034-v2), monthly study calendar (4 tones, today framed, tooltip), today's tasks (#67), streak badge. Cards of later phases (My rooms, coin badge, achievements strip) are not shown (K5). **Done in task 038-v2** (no migration; also: refetch at `day_ends_at` on Home and Statistics, the `['courses']`/`['tasks']` hooks gathered in `data/courses`, durations in `shared/format` + the common namespace) | Vitest for tone mapping; Playwright: Home with seeded data, ✓ after 25 min |
| **P2-06** Edit functions | `edit_session` (pause clipping #51, no future #57), `add_manual_session` (the UI sends mode `free`, K7), `delete_session` (#52), without coins. **Migration**. **Done locally in task 042** (migration `session_edits`, pushed — task 064; `add_manual_session` takes no mode and always writes `free`, task 042-v2; overlap returns `session_overlap`; a trigger on `session_details` checks that a session's task belongs to its course, task 042-v3) | pgTAP: ownership, finished only, overlap, future, clipping |
| **P2-07** Session history UI | List, edit, manual add (no mode choice, K7), delete; change a session's course and task (K8, direct update of `session_details`); times in the saved timezone with a note when the browser's differs (K9); error states (overlap, future, start after end). After an edit, a manual add or a delete the `['stats']` queries are refreshed (`STATS_KEY`, `src/data/stats/useStats.ts`; task 035-v2). **Done locally in task 044** (migration `session_history`, pushed — task 064; decisions of task 044-v2: local times turned into instants in SQL with the daylight-saving rules of DATABASE.md §5.2, K8 read as one atomic save of times and course/task, finished sessions touching the range in pages of 20) | Playwright: edit, manual add, change course, overlap error |
| **P2-08** General error helper (small) | Rename `private.raise_timer_error` to a general name (e.g. `private.raise_api_error`), since P2-01 already uses it for non-timer codes (task 034-v3). **New migration only; the old migrations stay unchanged:** create the new helper, `create or replace` every function that calls the old one (P1-10 timer functions and `private.require_user`, `private.lock_active_session`; P2-01 `get_daily_minutes`), then drop the old helper. A plain `alter function … rename` is not enough: PL/pgSQL bodies call it by name at run time. Best before P2-06, which adds new error codes. **Migration**. **Done locally in task 039** (migration `general_error_helper`, pushed — task 064; `get_course_minutes` of P2-04 was switched too, eight callers in all) | pgTAP: every existing error code unchanged (the current tests pass as they are); the old helper is gone; the new one is not executable by `PUBLIC`, `anon` or `authenticated` |

**Acceptance criteria:**

- The streak matches every example in GAMIFICATION.md §4 (pgTAP).
- Statistics, goals and the calendar show correct values for seeded data in both TR and EN
  locales.
- Editing, adding and deleting sessions works; overlaps and future times are refused with
  translated messages.
- The definition of done holds.

**Status (task 045, 2026-12-03):** Phase 2 is **done locally**: P2-01 … P2-08 are built
and tested. The P2-06 and P2-07 migrations (`session_edits`, `session_history`) were
**pushed to the hosted project** by the user (confirmed in task 064, 2026-12-05). Closing
check: the whole-schema security tests of SECURITY.md §3.1 (`search_path`, `anon`) were
added and pass (`supabase/tests/whole_schema_security_test.sql`).

---

## Phase 3 — Rooms

**Goal:** friends study together in persistent rooms and see each other live.

**Scope:** rooms, memberships, chat; roommate RLS; invite tokens and the invite screen;
roles and room settings; Realtime (private Presence and Postgres Changes); room statistics
in TypeScript.

**Out of scope:** the removal block for rejoining (#48, deferred); "Better together"
(Phase 4); rate limits (🚀, ADR-0027).

**Relies on:** ADR-0005, 0006, 0012, 0014, 0016, 0017, 0023, 0027; DATABASE.md §1.4, §4,
§5.5, §6; SECURITY.md §1.1–§1.4, §3; UI_UX.md §2.5, §2.6, §2.10, §3.2.

**Dependencies:** Phase 1 (sessions), Phase 2 (statistics patterns). Before the first
Phase 3 migration, `session_edits` and `session_history` are pushed to the hosted project
(K16, the user's step). Planned in task 046 (report `reports/046-phase-3-plan.md`);
decisions K1–K16 taken in task 046-v2:

- **Limits (ADR-0038, accepted in task 047):** member limit 1–20, default 10 (K1); lowering below the
  member count refused (K2); at most 10 open memberships per user (K3). Answers #13–#15.
- **No ordered ranking** (K4, #27); **no cooperative room goal** in this phase (K5, #26).
- **Own membership rows readable** by their user, so a removed user learns of it (K6).
- **Room statistics from SQL (ADR-0039, accepted in task 047):** per-member minutes per day and in
  total and the room's shared time, no intervals (K7); days in the viewer's timezone
  (K8); finished sessions in SQL, the live part in TS (K9).
- **"Team player" stays in Phase 4** (K10). **Chat messages 1–500 characters** in the
  database; rate limit in P5-07 (K11).
- **Invite URL `/invite/<token>`**, token removed from the address bar after it is read
  (K12). **Multi-user e2e users from the local Auth admin API, local stack only** (K13).
  **CI starts Realtime** (K14). **RLS helpers executable by `authenticated`** on the
  conditions of SECURITY §3.1 (K15). Presence identity spoofing is an accepted limitation.
- **Decided in task 047:** roommates read only the active session (K17); live shared time
  from the overlap of currently active sessions only (K18). UI round 1 proposed in task
  047 and accepted in task 048 (report `reports/047-phase-3-ui-round-1.md`, UI_UX §2.5, §2.6,
  §2.10). **P3-01 done locally** (task 048: plan accepted in 048-v2 with Q1–Q4; migration
  `rooms`, pushed after the Phase 2 migrations, K16; task 064).
  **P3-02 done locally** (task 050: plan P1–P7 accepted in 050-v2; migration `room_functions`,
  pushed; task 064). `leave_room` moved from P3-03 to P3-02 (P1); the integration
  suite moved from P3-04 to P3-02 and runs in CI (P5).
  **P3-03 done locally** (task 052: plan Q1–Q7 accepted in 052-v2; `remove_member`
  regenerates the invite link; migration `room_roles`, pushed; task 064).
  P3-00 postponed (task 051).
  **P3-04 done locally** (task 053: plan R1–R6 accepted in 053-v2; experiments E1–E5; ADR-0040
  accepted in 053-v3; migration `realtime`, pushed (task 064); CI starts Realtime,
  K14). **Accepted (task 054):** the `data/` subscriptions that update the query cache are built with
  the UI tasks P3-06/P3-07 that use them (not in P3-04).
  **P3-05 done locally** (task 054: plan S1–S7 accepted in 054-v2; `get_room_stats`, its
  private core for "Better together", `domain/rooms` live part, shared cases; migration
  `room_stats`, pushed; task 064). **Accepted (task 055):** the client part of
  P3-05 (the `data/` call of `get_room_stats` and its error codes) is built with P3-07.
  **P3-06 done locally** (task 055: plan S1–S7 accepted in 055-v2; no migration). The room
  page is the smallest one (S2), completed in P3-07; who is online or studying on the room
  cards comes with P3-09 (S3); leaving with P3-08 (S5).
  **P3-07 done locally** (task 057: plan Q1–Q9 accepted in 057-v2; no migration; report
  `reports/057-room-page.md`). The `room:<id>` channels with Presence are opened for the whole
  app (Q1 (a)), so the Presence part of P3-09 already exists; P3-09 only adds the cards. The
  message quota note of task 056 is resolved: DELETE is bound only on `room_memberships`.
  **Accepted limitation (task 057-v3):** other members see a removal only after a refetch
  (SECURITY §2.8); reconsidered in P3-08.
  **P3-08 done locally** (task 058: plan Q1–Q9 accepted in 058-v2; ADR-0041 accepted in
  058-v3, superseding ADR-0014; migration `room_settings`, pushed
  (task 064); report `reports/058-room-settings.md`). Renaming by owners, a confirmation
  before deleting, and the 1-minute read window on closed memberships, which resolves the
  limitation of task 057-v3 (removals and leaves now reach the other members live).
  **P3-09 done locally** (task 062: plan Q1–Q9 accepted in 062-v2; no migration; report
  `reports/062-my-rooms.md`). Home's "My rooms" card as a full-width third row, and the live
  summary and status lines on the Rooms page cards; no new channel or query per room.
  **S4 updated (accepted, task 063):** membership events on the room channels also refetch the
  rooms list, so other members joining or leaving show live on Home and the Rooms page.

**Status (task 064, 2026-12-05):** Phase 3 is **done, in the cloud**: P3-01 … P3-09 are
built and tested, and every Phase 2 and Phase 3 migration is pushed to the hosted project
(the user's `migration list --remote`: 19 on both sides, the last one `room_settings`).
**P3-09 (task 062) and the S4 update (task 063) wait for the frontend deploy** (the user's
step, DEPLOYMENT.md); they need no migration. P3-00 (Supabase CLI update) stays postponed
(task 051).

| Task | What | Tests |
| --- | --- | --- |
| **P3-00** Supabase CLI update (small, task 045) | **Postponed (task 051):** the download of the platform package `@supabase/cli-windows-x64@3.5.0` got stuck on the network (0 bytes for 15+ minutes); `node_modules` was restored to 3.3.0 from the npm cache, `package.json` and the lock file unchanged. To be retried on another network with `--fetch-timeout=60000 --fetch-retries=2`. Release notes 3.4.0/3.5.0 read: nothing affects this project (Postgres 17; `config.toml` kept), `status -o env` keys to be checked after the update. Update the Supabase CLI from 3.3.0 to the current version (3.5.0 was offered on 2026-12-03); read its changelog for changes to `config.toml`, `db push` and `test db`; keep `--remote` for hosted steps. No migration | The whole pgTAP suite, `npm run test:e2e` and the CI job pass with the new version |
| **P3-01** Rooms: database and RLS | `rooms` (`member_limit` 1–20), `room_memberships` (interval exclusion; readable by room members and by the row's own user, K6), `room_messages` (1–500 characters, K11; `created_at` forced); RLS helper functions in `private`, executable by `authenticated` only on the K15 conditions; roommate policies on `profiles`, and on `sessions`, `session_pauses` for the **active** session only (K17). Plan round first. **Migration** | pgTAP: every row of SECURITY.md §3.2 for these tables; the list of `private` functions executable by `authenticated` fixed by name |
| **P3-02** Room and invite functions | `create_room` (32-byte token), `get_invite_room_name` (name; room id only for a member, P2), `join_room` (room lock, member limit, per-user room limit under a per-user lock, K3; already a member → the room, P3), `regenerate_invite_link`, `leave_room` (creator names a successor; the last member deletes; moved from P3-03, task 050 P1). Every wrong token → `invite_invalid`. No reward check (K10). **Migration**. Integration suite `tests/integration/` with admin-API users (moved from P3-04, P5) | pgTAP `room_functions_test.sql`; integration races (member limit, 10-room limit, last two leave, join vs regenerate); two-user e2e: a roommate's running session never in the user's own timer |
| **P3-03** Role functions | `set_owner_role`, `step_down`, `remove_member`, `transfer_creator_role`, `delete_room`, `set_member_limit` (1–20, not below the member count, K2). **Migration** | pgTAP: every role rule of ADR-0014 |
| **P3-04** Realtime | Private channels only; `realtime.messages` Presence policies; publication tables (DATABASE.md §6); `data/` subscriptions that update the query cache. **CI starts Realtime** (K14). Realtime tests added to the integration suite of P3-02 (`tests/integration/`, local stack only). **Migration** | pgTAP for policies; integration tests: time-only visibility (ADR-0018), live delivery to a roommate and none to an outsider, parallel joins |
| **P3-05** Room statistics | SQL function: per-member minutes per day and in total, room shared time, current members only, former members without identity, days in the viewer's timezone, finished sessions only (ADR-0039, K7–K9). `domain/rooms`: the live part (K9, K18). Shared test-case file for shared time (ADR-0029). **Migration** | pgTAP with the shared cases (clipping to intervals, midnight, pauses, former members); Vitest for the live part |
| **P3-06** Rooms list and invite flow | Rooms screen, create room (limit 1–20, default 10), `/invite/<token>` route: token read into session storage and removed from the address bar (K12), kept through sign-in and first login; confirmation screen; error messages (invalid, full, room limit). **Note (task 050-v2):** `leave_room` deletes the room when the last member leaves (it returns `room_deleted`); the U5 leave confirmation must say so for the last member ("You are the last member. Leaving deletes the room."), wherever the leave dialog is built (P3-06 or P3-08) | Playwright: create a room, join it from a second user by link, full room |
| **P3-07** Room page | Members (online first, then by display name; no ranking, K4) and live status, time statistics (Week / Month, K8), chat. **Note (task 056):** the `user:<uid>` channel's DELETE binding on `room_memberships` has no filter (a delete sends only the primary key), so every deleted membership row in the project reaches every signed-in user and counts toward the Realtime message quota (free plan: 2M per month). Review it when the `sessions` and `session_pauses` bindings are added here. **Resolved (task 057):** no DELETE binding on `sessions` and `session_pauses` | Playwright: two users see each other studying and chat |
| **P3-08** Room settings panel | Owner and creator actions, leave warning for the last member. **Note (task 057-v3):** reconsider how other members learn of a removal live (today only on refetch, SECURITY §2.8). **Note (task 052-v2):** reconsider a confirmation for deleting the room in the UI round — ADR-0014 asks for none, but deleting removes everyone's chat irreversibly. **Both resolved in task 058 (ADR-0041):** a 1-minute read window on closed memberships; a confirmation before deleting. Also renaming by owners (`rename_room`, **migration** `room_settings`) | Playwright: promote, remove, hand over, delete (three users, `e2e/roomSettings.spec.ts`) |
| **P3-09** Home "My rooms" | Card with who is online and studying. **Done locally in task 062** (also the live Rooms page cards) | Playwright with two users (`e2e/myRooms.spec.ts`) |

**Acceptance criteria:**

- Two users in a room see each other online and studying within a few seconds; a third
  user outside the room sees nothing (pgTAP + integration test).
- Room total and shared time match the shared test cases; nothing is summed across rooms.
- Multi-user e2e tests run with two browser contexts; their users come from the local Auth
  admin API, on the local stack only (K13).
- Every rule of ADR-0014's permission table is covered by a pgTAP test.
- The definition of done holds.

---

## Phase 4 — Karamel

**Goal:** studying earns coins, coins dress Karamel, achievements reward milestones.

**Scope:** catalog and placement data; ledger and grants; coins in session functions;
a one-time backfill for earlier sessions; reward check (cats, achievements, "Better together"); shop and dressing; automatic
placement; achievements screen and Home strip; session summary card and celebrations.

**Out of scope:** later cats (#65), eyes-slot items, outfit slot, cat room.

**Relies on:** ADR-0008, 0020, 0021, 0022, 0024, 0028, 0029; GAMIFICATION.md; DATABASE.md
§1.5, §1.6, §5.3, §5.4; UI_UX.md §2.7, §2.8; assets README (automatic placement).

**Dependencies:** Phase 1 (session functions), Phase 2 (daily minutes, streak), Phase 3
(rooms, shared time). The art problems in the assets README (Known issues) should be fixed
before P4-01 measures the images.

| Task | What | Tests |
| --- | --- | --- |
| **P4-01** Placement tool | `tools/` script: cat landmarks and hood openings from the images (assets README); output values for the catalog | Vitest on the measuring functions; values compared with the README's prototype |
| **P4-02** Catalog | `cats`, `items`, `achievements` with placement columns and constraints; catalog data migration (ADR-0028 values) | pgTAP: constraints (slot/type, hood openings), read-only for users |
| **P4-03** Ledger and grants | `coin_transactions`, `user_cats`, `user_items`, `user_achievements`, `cat_equipment`; Karamel granted at sign-up; balance function | pgTAP: self-only, no direct writes, kind checks |
| **P4-04** Session coins | Coins in `end_session`, `add_manual_session`; corrections in `edit_session`, `delete_session`; the `minutes ÷ 2` shared cases and the pgTAP generator (ADR-0029) | pgTAP: ledger sum invariant; shared cases in Vitest and pgTAP |
| **P4-05** Reward check | Cat unlock types (tested even though no first-version cat uses them), achievements incl. "Better together" shared time in SQL and "Team player" in `create_room`/`join_room` | pgTAP: each achievement, never twice, never taken back; shared-time cases |
| **P4-06** One-time backfill | A one-time migration for data recorded before Phase 4: a `session_reward` entry of `floor(minutes ÷ 2)` for every finished session; Karamel granted to every existing user; the reward check run for every user, so achievements are evaluated retroactively (each still granted once, ADR-0008) | pgTAP: ledger invariant for backfilled sessions; running it twice grants nothing more; each achievement at most once |
| **P4-07** Shop and placement logic | `buy_item` with a per-user lock; `domain/placement` | pgTAP: negative balance, price, parallel purchases; Vitest: placement for each item type |
| **P4-08** Karamel screen | Dressing and shop on one screen, preview, "X more minutes", unequip by clicking again (#72) | Playwright: buy with enough coins; disabled button without |
| **P4-09** Rewards in the UI | Dressed Karamel in the menu, coin badge, live coins on the timer, session summary with coins and celebration, achievements screen and Home strip | Playwright: finish a session → summary with coins; earn "First step" |

**Acceptance criteria:**

- For every session, the ledger sum equals `floor(minutes ÷ 2)` after end, edit, manual
  add and delete (pgTAP); the shared cases pass in Vitest and pgTAP.
- Each achievement is granted once and never taken back.
- After the backfill, every session recorded before Phase 4 has its coins, every user has
  Karamel, and achievements earned earlier are granted once.
- Items are placed on Karamel by the rules of the assets README for all 13 items.
- The definition of done holds.

---

## Phase 5 — Polish and public launch

**Goal:** the app is polished and opens to the public with email-confirmed sign-up
(ADR-0031).

**Scope:** first-login flow; Pomodoro notifications; heartbeat and the forgotten-timer
suggestion; accessibility check; research for SMTP and the domain; custom SMTP and email
confirmation; the 🚀 items of SECURITY.md and ADR-0027 (rate limits, browser hardening,
Auth hardening, the removal block #48); privacy and legal review (#32); opening sign-ups;
small UI polish items collected from earlier tasks (P5-11).

**Out of scope:** account deletion (Later), unless the privacy review (#32) requires it
before the launch.

**Relies on:** ADR-0007, 0016, 0017, 0019, 0027, 0030, 0031; UI_UX.md §3.1, §3.3, §3.4,
§6; SECURITY.md (🚀 items, §3.4).

**Dependencies:** Phases 1–4. **Must be answered in this phase:** #1 (heartbeat gap
threshold, from testing), #32 (privacy, legal, age policy), #48 (removal block), and the
SMTP provider and domain (from P5-05). Buying a domain, creating SMTP or other accounts and
opening sign-ups need the user's explicit permission; the user creates the accounts.

| Task | What | Tests |
| --- | --- | --- |
| **P5-01** First-login flow | Display name (pre-filled with the username, #83) → meet Karamel → daily goal (Skip) → Home; invite confirmation after it (#73) | Playwright: new user, with and without an invite link |
| **P5-02** Notifications | Permission at the first Pomodoro; notification at phase ends; in-page fallback (#69) | Playwright with a fake clock and mocked permission |
| **P5-03** Heartbeat and forgotten timer | `heartbeats` table and `heartbeat` function; client every 60 s; "End the session there?" suggestion; user decides #1 | pgTAP: self-only; Playwright with a fake clock |
| **P5-04** Accessibility check | Contrast rules with a tool (UI_UX.md §6.2), keyboard focus, reduced motion, 44 px targets, 1024 px width; list and fix findings | Playwright keyboard-only run of the main flows |
| **P5-05** Launch research | SMTP provider for Supabase Auth (free tier, limits, deliverability); domain requirement (sending domain with SPF/DKIM, the app's own domain on Cloudflare); costs. Report only, with sources; the user decides | — (report with sources) |
| **P5-06** Custom SMTP and email confirmation | Domain and SMTP set up by the user (with Claude's steps); SMTP in Supabase Auth; email confirmation on; TR and EN email texts; "check your email" screen | Playwright with the local stack's mail catcher (Mailpit): sign up → confirm → sign in; an unconfirmed user cannot sign in; manual check on the hosted project |
| **P5-07** Abuse limits | Per-user limits in the database (chat inserts move into a function, S1); a limit on how often the username can be changed (ADR-0033); `is_username_available` reviewed (S7); **per-user row limits** (courses, tasks, sessions and later tables, so one account cannot fill the database; S9, security review F-8, task 031); Auth hardening (bot protection, leaked-password protection; S2 — password length and characters done in task 031); the removal block (#48, I3); Realtime quota (T6) reviewed | pgTAP: limits and the removal block |
| **P5-08** Browser hardening | Security headers: **done in task 031** before the first deploy (CSP, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy: no-referrer`; `securityHeaders.ts`, X4) — here only reviewed for Realtime and any new origin; invite token removed from the address bar after it is read (I4) | Playwright: headers present (`e2e/csp.spec.ts`, task 031); token gone from the URL |
| **P5-09** Privacy and legal review | #32: privacy notice, legal requirements, age policy; what must exist before the launch (e.g. account deletion). Report; the user decides | — (report with sources) |
| **P5-10** Public launch | Full Vitest, pgTAP and Playwright runs; every 🚀 item in SECURITY.md done or accepted by the user; sign-ups opened with email confirmation (with the user's permission); smoke test with a new user on the hosted app | Report with results |
| **P5-11** UI polish (small items) | Collected from finished tasks (task 038-v3): a "today" line under the Home greeting, as in the mockup (e.g. "You are at three quarters of your goal today"); a visible arrow-key hint on the Home study calendar; the date formats that Home and Statistics both build with Intl (weekday, day, month) moved to `shared/format`, next to the durations; a lint check (custom oxlint/ESLint rule or a Vitest source scan) that flags a `.from(…).select` in `src/data/` without an `.eq('user_id', …)` filter, so new own-data reads keep the rule of DATABASE.md "Conventions" (suggested in task 049, noted in task 050). **Notes (task 060, added in task 061):** `e2e/history.spec.ts` ran past its 30 s timeout in 2 of 3 e2e runs while the integration suite ran at the same time (waiting for "Add a session manually" after a reload, and for the End field); it passed in the next 4 runs and was not investigated. Save the full integration output to a file (for example a reporter writing under `test-results/`), so that the message of a failure that does not come back is kept: the original `roomRoles.test.ts` and member-limit failures of task 058 could not be traced, as only a filtered summary was left | Vitest for the moved formats; Playwright: the line and the hint visible; for the task 060 notes, `history.spec.ts` with 8 workers next to `test:integration` |

**Acceptance criteria:**

- All tests pass; the SECURITY.md §3.4 checks pass on the hosted project.
- A new user can sign up only with a confirmed email address, then join a room by link
  and study with friends.
- Every 🚀 item in SECURITY.md is done or explicitly accepted by the user; #32 is decided.
- The definition of done holds.

---

## Later (after Phase 5)

Not scheduled; each needs its own decision or design first.

- Account deletion (ADR-0026; designed in DATABASE.md §5.5; admin API check in DATABASE.md
  §8).
- Later cats and their unlock rules (#65); eyes-slot items; outfit slot; cat room.
- Cooperative room goal (#26); ambient sounds and themes (#28).

---

## Phase 0 end check

WORKFLOW.md: Phase 0 ends when every planned document exists, OPEN_QUESTIONS contains
nothing that blocks Phase 1, and the user approves the roadmap.

- **Documents:** all planned Phase 0 documents now exist (CURRENT_STATE, ADRs,
  PRODUCT_RESEARCH, TECH_RESEARCH, GAMIFICATION, DATABASE, SECURITY, UI_UX, ARCHITECTURE,
  ROADMAP).
- **Open questions that block Phase 1:** **none**. #41 (Node.js version) is scheduled as
  the first Phase 1 task (P1-01), as the user decided.
- **Open questions needed later:**

| # | Topic | Needed by |
| --- | --- | --- |
| 78 | Where the app runs before hosting, with real data (Proposed) | Resolved in task 013 (ADR-0030) |
| 13 | Member-limit upper bound | Phase 3 (P3-02) |
| 14 | Lowering the limit below the member count | Phase 3 (P3-03) |
| 15 | Per-user room limit | Phase 3 (P3-02) |
| 27 | Room ranking | Phase 3 (P3-07) |
| 1 | Heartbeat gap threshold | Phase 5 (P5-03) |
| 9 | Hosting | Resolved in task 013-v2 (ADR-0030: Cloudflare Workers) |

- **Not needed for Phases 1–5:** #8 (state library, only if needed), #26, #28, #32, #48,
  #65. (Task 013-v2: #32 and #48 are now needed in Phase 5, ADR-0031.)
- **Roadmap approved** by the user (task 012-v2). **Phase 0 is complete.** Phase 1 starts
  with P1-01.
