# Karamel-hub — current state (single source of truth)

Last updated: 2026-12-03 · **Phase 2 (Tracking) done locally** (task 045; the P2-06 and P2-07 migrations `session_edits` and `session_history` are waiting to be pushed to the hosted project — the user's step, planned for the evening of 2026-12-03, before any Phase 3 migration (task 046-v2, K16)) · **Phase 3 (Rooms) planned** (task 046, report `reports/046-phase-3-plan.md`): decisions K1–K16 taken in task 046-v2; ADR-0038 (room limits) and ADR-0039 (room statistics from SQL) accepted in task 047 with K17 and K18; Phase 3 UI round 1 accepted in task 048 (report `reports/047-phase-3-ui-round-1.md`, UI_UX §2.5, §2.6, §2.10); **P3-01 (rooms tables, K15 RLS helpers, roommate policies; report `reports/048-rooms-database.md`) done locally** (task 048; migration `rooms` not pushed to the hosted project yet — the user's step, after `session_edits` and `session_history`, K16); task 049: every read of own data carries an explicit user filter ("RLS is for security, not a filter", DATABASE.md Conventions), unit-tested; **P3-02 (room and invite functions: `create_room`, `get_invite_room_name`, `join_room`, `regenerate_invite_link`, `leave_room`; integration suite `tests/integration/` in CI; report `reports/050-room-functions.md`) done locally** (task 050; migration `room_functions` not pushed to the hosted project yet — after `rooms`, K16); first task P3-00 (Supabase CLI update) ([ROADMAP.md](ROADMAP.md)): planned in task 033; decisions K1–K9 accepted in task 033-v2 (K1 as ADR-0036, accepted in task 034-v2); **P2-01 (daily minutes and streak in SQL) done locally** (task 034; migration not pushed to the hosted project yet — the user's step); **P2-02 (statistics logic: `domain/stats`, `data/stats` schemas and hooks, no UI) done** (task 035); **P2-03 (goals in Settings, hours + minutes; goal upper bounds) done locally** (task 036; migration `goal_bounds` not pushed to the hosted project yet — the user's step); **P2-04 (statistics screen) round 1 done**: screen decisions D1–D10 accepted in task 037-v2 (report `037-statistics-screen.md`), ADR-0037 accepted in task 037-v3; **round 2 done locally** (task 037-v4: `get_course_minutes` migration not pushed to the hosted project yet — the user's step; Statistics page live in the menu) · **P2-05 (Home cards) done** (task 038-v2; no migration) · **P2-08 (general error helper `private.raise_api_error`) done locally** (task 039; migration `general_error_helper` not pushed to the hosted project yet — the user's step) · **P2-06 (edit functions `edit_session`, `add_manual_session`, `delete_session`; a session's task must belong to its course) done locally** (task 042; migration `session_edits` not pushed to the hosted project yet — the user's step) · **P2-07 (session history on the Statistics page: list, manual add, edit with course/task, delete) done locally** (task 044; migration `session_history` not pushed to the hosted project yet — the user's step, together with `session_edits`) · **Phase 1 complete** (task 033-v2); the friends' sign-up window is opened when needed, not an open step (task 045; ADR-0035, DEPLOYMENT.md §6) · Phase 1 summary: P1-01 … P1-04 done (start checks, scaffold, database base, hosted project, profiles and settings; every migration is on the hosted project); P1-05 (sign-in and sign-up) done locally, the first hosted sign-up is part of P1-14; P1-06 (app shell) done locally; P1-07 (courses and tasks tables) done and pushed to the hosted project; P1-08 (courses and tasks screen) done locally; P1-09 (sessions tables) done and pushed to the hosted project; P1-10 (timer functions) done and pushed to the hosted project; P1-11 (timer logic in `domain/timer`) done; P1-12 (timer UI: timer card on Home, timer strip with Stop and Continue, `server_time` function; screen decisions accepted in task 027-v2) done and pushed to the hosted project; P1-13 (basic settings: username, display name, language, timezone; Home greeting with the display name; no new migration) done locally; **P1-14 (deployment) done** — the app is live on Cloudflare Workers with the hosted project (first deploy 2026-12-02 by the user; URL public since task 045: https://karamel-hub.gozdekcr.workers.dev, in the README), sign-ups closed after the user's own sign-up (a new sign-up checked to be refused), Supabase URL configuration set; **when needed:** the friends' sign-up window (ADR-0035, DEPLOYMENT.md §6; task 045); task 031 (fixes from the security review of task 030): passwords ≥ 8 characters with a letter and a digit, security headers (CSP) generated at build time, stricter bundle check, ADR-0035; task 032: Zod without JIT (no `eval` under the CSP), e2e tests fail on any CSP violation · Features: sign-up, sign-in, sign-out, app layout (menu, Karamel, coming-soon pages), courses and tasks page, study timer (Pomodoro with automatic break and Continue, free timer with pause), settings page (goals included), statistics page with session history (locally)

If this document conflicts with another document, this document and the code win.
Undecided items live in [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).

## Product

A study & productivity web app. Fully usable alone; optional persistent study rooms let
people see each other's study time in realtime. A cat-collection system rewards studying.

## Product decisions (Accepted)

| Topic | Decision |
| --- | --- |
| Platform | Desktop browser only. No mobile app or PWA for now. |
| Users | Multi-user. Until the Phase 5 launch only the user's friends (new sign-ups closed after they sign up); public sign-up with email confirmation from Phase 5 (ADR-0031). Solo use is fully supported; rooms are optional. |
| Primary users | The design is driven by university students who want to study together from different places. Goal: study-group members motivate each other remotely. |
| Rooms | Persistent while they have members. A user can join several rooms. Anyone with the invite link can join. All members can see and share the link; owners regenerate it. |
| Room owners | A room can have several owners; any owner can make a member an owner and remove or demote other owners (like WhatsApp group admins). Permission table in ADR-0014. |
| Creator role | Exactly one member holds the creator role (first the room's creator; always an owner). Nobody can remove or demote them. Only they can delete the room. They can hand the role over at any time (and must when leaving); the receiver becomes an owner if needed, the previous holder stays an owner. |
| Leaving a room | Members and owners leave freely; the creator-role holder hands the role over first. The last person sees a warning and the room is deleted. |
| Empty rooms | A room with no members is deleted automatically and cannot be joined again. |
| Deleting a room | Only the creator-role holder, at any time, without confirmation. The room simply disappears; nobody is notified. |
| Room size | The creator chooses a member limit of 1–20 (10 pre-filled); current owners can change it later, never below the current member count. A user can be in at most 10 rooms. Checked in the database (ADR-0038). |
| Sessions | A user's sessions never overlap, including edited and manually added sessions. |
| Room stats | Each room shows per-member time, room total time and room shared time, for a week or month in the viewer's timezone; no ordered ranking. Values come from SQL (minutes, no session intervals); the running sessions' live part is added in TS (ADR-0039). |
| Privacy in rooms | Members see only study time (studying or not, durations). Never courses or tasks. Roommates read only each other's **running** session; past study reaches them only as minutes from SQL (ADR-0039). |
| Timer in rooms | The user starts one personal timer; it shows and counts in all their rooms. |
| Friends | No friends system for now (may be added later). |
| Messaging | Room chat only. No direct messages. |
| Languages | Turkish and English. |
| Cheating | Not a design goal. Coins exist for fun; sessions can be edited freely. |
| Cats | First version: one cat, Karamel, granted at sign-up (ADR-0028). Cats are never bought and never removed; the unlock rules (10 h, 50 h, 3-day and 7-day longest streak) stay in the design for later cats. |
| Coins | 30 coins/hour: `floor(minutes ÷ 2)` per session when it ends; pomodoro and free timer equal. 5 one-time achievements (20–75 coins each, list in ADR-0021). Edited sessions are recalculated with a correction entry; achievement coins are kept. Balance may go negative; no buying while negative. |
| Streak | A day counts with ≥ 25 minutes; midnight in the user's timezone, sessions split at midnight. 1 missed day per calendar week (Monday to Sunday) is forgiven automatically (keeps, does not add). A day's study seconds are summed, then rounded down; only finished sessions count (task 033-v2). Forgiveness only protects a running streak: a day missed while the streak is 0 does not use the week's forgiveness (task 034-v2). Calculated only in SQL (DATABASE.md §5.7). |
| Shop | 13 items in the head and neck slots (eyes slot empty for now), 2,350 coins in total; bought once, usable on all cats. List in ADR-0028. Items are placed on the cat automatically (assets README); placement values are catalog data. |
| Goals | A daily and a weekly goal in minutes; optional, no default; private (owner-only `user_settings`, with timezone and language). No history: past days are evaluated against the current goal. Daily 1–1,440, weekly 1–10,080 minutes; entered as hours + minutes, minutes 0–59 (task 033-v2; checked in the database since P2-03, task 036). Both fields empty clears a goal. The weekly goal may be smaller than the daily one (task 036-v2). |
| Daily values | Every value grouped by the user's day (charts, study calendar, goal rings, streak) comes from SQL; TypeScript adds only today's part of the running session (ADR-0036, task 033-v2, accepted in task 034-v2). Functions `get_daily_minutes` (at most 366 days), `get_streak`, `get_today` (DATABASE.md §5.7, P2-01). Per-course totals of a range: `get_course_minutes` (built in task 037-v4, no `private` core; DATABASE.md §7). |
| Statistics screen | Decided in task 037-v2 (UI_UX.md §2.4): Week / Month with ‹ › and the range in the URL; summary tiles; daily bar chart (hand-written SVG, ADR-0037) with a goal line, ✓ on goal-met days and a table equivalent; per-course HTML bar list ("No course" last, archived courses labelled); today includes the running session's live part; daily average = total ÷ days of the range started up to today; month view weekly goal over the full Monday–Sunday weeks touching the month; D11 (task 037-v4): in the goal tiles, today and the current week count only once their goal is met, otherwise they are left out. Built in task 037-v4. Session history (card E) built in task 044 (P2-07): UI_UX.md §2.4. |
| Session history (Phase 2) | Manual sessions ask no mode and are saved as `free`; a finished session's course and task can be changed; times are entered in the saved timezone, with a note when the browser's differs (task 033-v2). Only the user's own finished sessions are edited or deleted; times not in the future, start before end, no overlap (code `session_overlap`, task 042-v2). A session's task must belong to its course (or both have no course), checked whenever a course or task is written (code `task_course_mismatch`, task 042-v3; DATABASE.md §3). The Statistics screen is built in two rounds: screen proposal, then code (P2-04). |
| Profiles | `profiles` holds only the username and the display name, which room members can read (ADR-0033). Sign-up asks for email, password (at least 8 characters with a letter and a digit, task 031) and a unique username (3–20 characters, `a-z 0-9 _ .`, no dot at the start or end, no two dots in a row, case-insensitive, some names reserved); sign-in is email + password. The display name starts as the username and can be changed (≤ 30 characters, Turkish letters allowed); the username can be changed too. Rows are created by a trigger at sign-up. |
| Account deletion | **Later phase.** The user's sessions, chat messages, membership history and all personal data are deleted; room statistics shrink accordingly. The creator role passes to the oldest owner, else the oldest member; an empty room is deleted. |
| Release | Phases 1–4: friends only, on the hosted project; new sign-ups closed once they have signed up; a friend who joins later signs up while sign-ups are opened for a short time (ADR-0035). Phase 5: public launch with email-confirmed sign-up (custom SMTP) after the 🚀 security items; privacy, legal requirements and the age policy are reviewed in Phase 5 (OPEN_QUESTIONS #32). ADR-0031. |
| Courses and tasks | Owner-only. A session can link to one course and one task (optional). A task has an optional course of the same user. Course name 1–50 characters, unique per user without regard to case (archived courses included); task title 1–200 characters; both trimmed (task 022). |
| Session editing | Pauses are clipped to the new range. Times cannot be in the future. A user can delete a finished session; its coins are corrected to 0, rewards already granted stay. |
| Room chat | Members see the whole history; messages cannot be edited or deleted. Rooms have a required name. Limits: display name 30, room name 50, message 500 characters (task 046-v2; was 1,000). |
| Gamification visibility | Cats, items and coins are visible only to their owner. |
| Timezone and language | Taken from the browser at sign-up; past days use the current timezone. Both can be changed in Settings; after sign-in the saved language replaces the browser's (P1-13, task 028). |
| Email verification | Off for the friend-group stage; turned on with custom SMTP in Phase 5, before the public launch (ADR-0031). |
| Layout | Fixed left menu with the user's dressed Karamel above it; a timer strip (elapsed time + stop) at the top of pages while a session runs. Screens and flows in [UI_UX.md](UI_UX.md). |
| Pomodoro | Fixed 25 minutes of work and 5 minutes of break; no manual pause (only the automatic break, task 025-v2). The break starts automatically (stored as a pause from the exact phase end); the next work phase starts when the user clicks "Continue". Browser notification at phase ends; permission asked at the first Pomodoro. |
| First login | Sign-up → display name (pre-filled with the username, can be left as is) → meet Karamel → daily goal (can be skipped) → Home. |
| Home | Cards of later phases are not shown until their phase (task 033-v2): in Phase 2 no My rooms, coin badge or achievements strip. The streak ring fills live and shows a ✓ after 25 minutes today. Greeting with coin and streak badges; timer card (2 columns, dark caramel `#8E5222`) with goal rings; My rooms, Today's tasks (open + done today), monthly study calendar (4 tones, today framed); achievements strip. **Phase 2 cards built in task 038-v2** (UI_UX.md §2.2): Goals beside the timer; Today's tasks (no archived courses' tasks, at most 6, checkable) beside the calendar (2 columns, 1–4 dots per tone, one Tab stop with arrow keys); streak badge encouraging at 0; refetch at `day_ends_at` on Home and Statistics. |
| Visual direction | Pastel, low contrast, large rounded cards (26 px), ring charts, personal greeting. Palette from Karamel (UI_UX.md §6.2); one font, Nunito, self-hosted (headings 700–800, body 400–800, timer digits included; Fredoka removed because it lacks ğ Ğ İ ş Ş); clickable areas ≥ 44 px; minimum window width 1024 px. Contrast rules (form-field borders `#7A5E4B`, ≥ 3:1, since task 021-v3), calendar tones, errors (pink + icon), reduced motion and visible focus in UI_UX.md §6. |
| Gamification later | Four more cats (draft art kept on the user's computer, deliberately not in the repo; ADR-0028), eyes-slot items, outfit slot, cat room, 150-hour and 30-day streak cats. |
| Phase order | 1 Core → 2 Tracking → 3 Rooms → 4 Karamel → 5 Polish and public launch (custom SMTP, email confirmation, 🚀 security items, privacy review); account deletion comes later. The user uses the app from Phase 1; Phase 4 includes a one-time backfill of coins and achievements. Tasks in [ROADMAP.md](ROADMAP.md). |
| Where the app runs | **A hosted Supabase project from Phase 1**; the user's friends can use the app from Phase 1, so its data is real and the hosted database is never reset. Local development and tests stay on the local stack. The frontend runs on **Cloudflare Workers with static assets**. The hosted project exists (`karamel-hub`, Europe, Free plan, "Automatically expose new tables" off) and has the first 7 migrations (the last one `…_server_time.sql` of P1-12, task 027-v3); P2-01's `20261202154029_daily_minutes_and_streak.sql` (task 034) is applied **locally only** and waits for the user's backup and `db push --remote`; the frontend is deployed (P1-14, 2026-12-02) at https://karamel-hub.gozdekcr.workers.dev — public since task 045 (README "Try it"); sign-ups stay closed, so the URL alone lets nobody create an account (ADR-0031); Wrangler config `wrangler.jsonc`, `npm run deploy`, steps and current state in [DEPLOYMENT.md](DEPLOYMENT.md). New sign-ups are closed; they open only for short windows (ADR-0035). The hosted data is dumped to the git-ignored `backups/` with `npm run db:backup` before each `db push` (ADR-0030); the Free plan has no automatic backups and pauses after 1 week without activity. |

## Architecture decisions

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](decisions/0001-backend-supabase.md) | Supabase (Auth, PostgreSQL, Realtime); backend logic in the database | Accepted |
| [0002](decisions/0002-frontend-layering.md) | `domain/` · `data/` · `features/` layering | Partially superseded by 0024 (streak and reward rules); extended by 0029 |
| [0003](decisions/0003-timer-and-session-model.md) | One active personal session; `started_at` + pauses; server time | Accepted |
| [0004](decisions/0004-room-model.md) | Persistent rooms with a single owner | Superseded by 0013 |
| [0005](decisions/0005-room-statistics.md) | Room stats derived from sessions; total vs shared (sweep-line) | Partially superseded by 0039 |
| [0006](decisions/0006-realtime-and-privacy.md) | Presence per room, status from active session, time-only visibility | Accepted |
| [0007](decisions/0007-forgotten-timer-and-session-editing.md) | No auto-stop; heartbeat suggestion; free session editing | Accepted |
| [0008](decisions/0008-coin-ledger.md) | Coin ledger; rewards granted by DB functions | Accepted |
| [0009](decisions/0009-server-state-tanstack-query.md) | TanStack Query for server state | Accepted |
| [0010](decisions/0010-i18n-principle.md) | Key-based i18n, feature namespaces, TR + EN | Accepted |
| [0011](decisions/0011-sessions-never-overlap.md) | A user's sessions never overlap; DB exclusion constraint | Accepted |
| [0012](decisions/0012-room-member-limit.md) | Per-room member limit chosen by the creator, changeable by owners, checked in the DB | Accepted |
| [0013](decisions/0013-room-model-multiple-owners.md) | Persistent rooms, invite link, membership history, multiple owners | Superseded by 0014 |
| [0014](decisions/0014-room-model-creator-role.md) | Multiple owners plus one transferable creator role (protection, deletes the room); empty rooms deleted; permission table | Accepted |
| [0015](decisions/0015-frontend-libraries.md) | i18next + react-i18next; React Router (declarative mode); Zod; (charts: see 0037) | Partially superseded by 0037 (charts) |
| [0016](decisions/0016-database-implementation-rules.md) | Overlap via GiST exclusion + btree_gist; room-visible data in a time-only table; heartbeat table outside Realtime | Accepted |
| [0017](decisions/0017-realtime-private-channels.md) | Private Realtime channels for room Presence; free plan sufficient | Accepted |
| [0018](decisions/0018-local-development-and-testing.md) | Supabase CLI + Docker, migrations in git; Vitest, Playwright, pgTAP, supabase-js RLS tests | Accepted |
| [0019](decisions/0019-react-typescript-vite.md) | React + TypeScript + Vite; client-rendered SPA | Accepted |
| [0020](decisions/0020-cat-unlocks.md) | Cats unlocked by study time and longest streak; permanent | Partially superseded by 0028 (cat list) |
| [0021](decisions/0021-coin-economy-and-shop.md) | 30 coins/hour, correction entries on edits, negative balance blocks buying; shop with 3 slots, 9 items | Partially superseded by 0028 (item list) |
| [0022](decisions/0022-streak-definition.md) | ≥ 25 min/day, user's midnight, 1 forgiven day per calendar week | Accepted |
| [0023](decisions/0023-invite-link-visible-to-members.md) | All members can see and share the invite link; owners regenerate it | Accepted |
| [0024](decisions/0024-gamification-catalog-in-database.md) | Catalog in database tables loaded by migrations; reward calculations only in SQL (except `minutes ÷ 2` and shared time, tested in both) | Partially superseded by 0036 (day-grouped values, charts included, from SQL) |
| [0025](decisions/0025-study-goals.md) | `profiles` = display name only; goals, timezone, language in owner-only `user_settings`; goals optional | Partially superseded by 0033 (username in `profiles`) |
| [0026](decisions/0026-account-deletion.md) | Account deletion deletes the user's data; creator role to the oldest owner or member | Accepted |
| [0027](decisions/0027-security-baseline.md) | Security baseline: email confirmation off until launch; 32-byte invite tokens; function placement and grants; 1-hour JWT; publishable key only | Partially superseded by 0033 (one `anon` function) |
| [0028](decisions/0028-first-version-catalog.md) | First version: one cat (Karamel); 13 items in head and neck slots; placement data in the catalog | Accepted |
| [0029](decisions/0029-phase-1-folder-structure.md) | Phase 1 folder structure (`src/app`, `shared/ui`, art in `public/art/`); shared Vitest/pgTAP test cases | Accepted |
| [0030](decisions/0030-phase-1-environment.md) | Node.js 26 LTS; Supabase CLI as an npm dev dependency; hosted Supabase project from Phase 1; frontend on Cloudflare Workers | Accepted |
| [0031](decisions/0031-release-path.md) | Phases 1–4 friends only with sign-ups closed; public launch in Phase 5 with custom SMTP, email confirmation and the 🚀 security items | Partially superseded by 0035 (later friends) |
| [0032](decisions/0032-lint-oxlint.md) | Lint with oxlint while on TypeScript 7 (`@/` imports, one lint block per feature); ESLint revisited later (#82) | Accepted |
| [0033](decisions/0033-usernames.md) | Unique username (3–20, `a-z 0-9 _ .`, reserved names) separate from the display name; visible to roommates; email sign-in; `is_username_available` is the only `anon` function; rows created by an `auth.users` trigger | Accepted |
| [0034](decisions/0034-query-hooks-in-data.md) | TanStack Query hooks that several features need live in `data/` next to their query; still no components in `data/` | Accepted |
| [0035](decisions/0035-later-friends-sign-up-window.md) | A friend who joins later signs up in a short sign-up window (sign-ups on, sign up, off); no accounts created in the dashboard | Accepted |
| [0036](decisions/0036-daily-minutes-from-sql.md) | Daily study minutes have one source, in SQL (charts and calendar included); TS adds only the live part of today; core functions in `private`, `public` wrappers | Accepted (task 034-v2) |
| [0037](decisions/0037-hand-written-svg-charts.md) | Charts are hand-written SVG components, no chart library (Recharts dropped); SVG hidden from screen readers, a table equivalent behind "Show as table"; meaning never by colour alone | Accepted (task 037-v3) |
| [0038](decisions/0038-room-limits.md) | Member limit 1–20 (default 10); lowering below the member count refused; at most 10 open memberships per user | Accepted (task 047) |
| [0039](decisions/0039-room-statistics-from-sql.md) | Room statistics from SQL: per-member minutes per day and in total and shared time, no intervals; viewer's timezone; live part in TS; roommates read only the active session; live shared time from overlapping active sessions | Accepted (task 047) |

## Tech under consideration (not final unless in an Accepted ADR)

Accepted: Supabase (ADR-0001), TanStack Query (ADR-0009), i18next + react-i18next, React
Router in declarative mode, Zod (ADR-0015), charts as hand-written SVG without a chart
library (ADR-0037, replaces Recharts), Supabase CLI, Vitest, Playwright,
pgTAP (ADR-0018), React, TypeScript, Vite (ADR-0019), Node.js 26 LTS and the Supabase CLI
as an npm dev dependency, Cloudflare Workers with static assets for the frontend (ADR-0030).
Pinned in P1-02 (exact versions in `package.json`): React 19.3.1, TypeScript 7.0.2, Vite 8.3.8,
TanStack Query 5.108.4, React Router 8.5.2, i18next 27.2.7, react-i18next 18.0.3, Vitest 5.1.1,
Playwright 1.65.1, Supabase CLI 3.3.0; added in P1-05: supabase-js 2.120.0, Zod 4.6.7; added in P1-14: Wrangler 4.170.0 (dev dependency, Cloudflare deploy). Lint: **oxlint** 1.95.0 with TypeScript 7 (ADR-0032); ESLint is
revisited when typescript-eslint supports TypeScript 7 (OPEN_QUESTIONS #82). CI: GitHub Actions runs
typecheck, lint, Vitest and build on pushes to `main` and on pull requests, and pgTAP and Playwright against a
local Supabase stack started in the job (P1-05).
Still open: the SMTP provider and domain (Phase 5 research, ADR-0031).

## Phase 0 progress (complete)

| Area | Status |
| --- | --- |
| Product idea and scope | Done (this document) |
| Core architecture decisions | Done (ADR-0001 … 0014; later ADRs 0015 … 0029 come from the research and design tasks) |
| Product research | Reviewed ([PRODUCT_RESEARCH.md](PRODUCT_RESEARCH.md)) |
| Technical research | Reviewed; decisions in ADR-0015 … 0019, hosting deferred ([TECH_RESEARCH.md](TECH_RESEARCH.md)) |
| Database design | Draft ([DATABASE.md](DATABASE.md)); #49–#58 accepted in task 007-v2 |
| Security | Draft ([SECURITY.md](SECURITY.md)); decisions in ADR-0027 |
| Gamification design | Done (ADR-0020 … 0022, ADR-0028, [GAMIFICATION.md](GAMIFICATION.md)); art in `public/art/`, placement rules in `docs/assets/README.md`; placement re-implemented and tested in Phase 1 |
| UI/UX | Decided ([UI_UX.md](UI_UX.md)) |
| Architecture overview | Done ([ARCHITECTURE.md](ARCHITECTURE.md)); folder structure in ADR-0029 |
| Roadmap (Phase 1+) | Approved ([ROADMAP.md](ROADMAP.md)) |
