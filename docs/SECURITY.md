# Security design

Last updated: 2026-12-02 (task 031: fixes from the security review of task 030) · first written in Phase 0 · **Status: draft for review (task 008)**

This document contains no code and no SQL. It is based on Accepted ADRs and
[DATABASE.md](DATABASE.md). Mitigations that needed a new decision were accepted in task 008-v2 and recorded in
[ADR-0027](decisions/0027-security-baseline.md) (former OPEN_QUESTIONS #6, #59–#64). Facts about
Supabase and PostgreSQL come from the official pages in [Sources](#sources) (read
2026-11-22); anything not confirmed there is marked **[not verified]**.

## Context and priorities

- In **Phases 1–4** a **group of friends** uses the app on the hosted project. After they
  have signed up, the user **turns off new sign-ups** (S6). In **Phase 5** the app opens to
  the public with email-confirmed sign-up (ADR-0031, CURRENT_STATE "Release").
- Cheating is not a design goal (CURRENT_STATE): a user inflating their **own** study time
  or coins is not a threat. A user reading or changing **someone else's** data is.
- **Priority** in the tables is for the friend-group stage:
  - **High** — a mistake here exposes private data or lets one user change another user's
    data, even among friends.
  - **Medium** — matters, but needs an unusual mistake or a hostile user.
  - **Low** — unlikely among friends.
- 🚀 **Before public launch** marks items that only become important when strangers can
  use the app. They are not needed for the friend-group stage; they are done in Phase 5,
  before sign-ups open to the public (ADR-0031, ROADMAP.md P5-05 … P5-10).

Status values: **Covered** (the design already handles it) · **Open** (a mitigation must
be done in Phase 1, or 🚀 before public launch) · **Accepted limitation** (known, see §2).

## Contents

1. [Threat table](#1-threat-table)
2. [Accepted limitations](#2-accepted-limitations)
3. [Phase 1 security checklist (pgTAP)](#3-phase-1-security-checklist-pgtap)
4. [Sources](#sources)

---

## 1. Threat table

### 1.1 Row Level Security (RLS)

| # | Threat | Impact | Mitigation | Covered by | Priority | Status |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | A table in the exposed schema without RLS. Supabase: such a table "is readable and writable by any role with a grant on it", and new tables in `public` start with every privilege granted | Anyone signed in (or anonymous) reads or changes the whole table | Enable RLS on **every** table in the exposed schema; a pgTAP test fails if one is missing (§3) | DATABASE.md §4; ADR-0001 | High | Open (Phase 1 test) |
| R2 | `session_details` readable by roommates | Courses, tasks and mode leak to the room (breaks ADR-0006) | Self-only read; no roommate policy. Private data lives only in this table (table split) | ADR-0006, ADR-0016; DATABASE.md §1.2, §4 | High | Covered |
| R3 | `user_settings` readable by others | Goals, timezone, language leak | Self-only read and update | ADR-0025; DATABASE.md §4 | High | Covered |
| R4 | `profiles` gains private columns later | RLS filters rows, not columns, so any new column is visible to roommates | `profiles` holds only the username and the display name; new private fields go to `user_settings`; a pgTAP test fixes its columns | ADR-0016, ADR-0025, ADR-0033 (invariant in CLAUDE.md) | Medium | Covered (P1-04 test) |
| R5 | `sessions` / `session_pauses` readable outside shared rooms | Strangers or former roommates see when someone studies | Roommate read only for the **active** session (and its pauses) of a current roommate; statistics as minutes from SQL (task 047) | ADR-0014, ADR-0039; DATABASE.md §4 note 1 | High | Covered (P3-01 test) |
| R6 | `rooms` (with `invite_token`) readable by non-members | Anyone gets the link and joins | Read only for current members; joining goes through `join_room` with the token | ADR-0014, ADR-0023; DATABASE.md §4 | High | Covered |
| R7 | `room_messages` read or written by non-members, or written as another user | Chat leaks, or messages appear under someone else's name | Read and insert only for current members; insert must have `user_id = auth.uid()`; `created_at` is set by the database, not the client | ADR-0006; DATABASE.md §1.4, §4 | High | Covered (Phase 1: force `created_at`) |
| R8 | Gamification rows (`user_cats`, `user_items`, `user_achievements`, `coin_transactions`) written directly | Free coins or items for **another** user; own coins are not a threat | Self-only read; no direct writes; only database functions write | ADR-0008, ADR-0024; DATABASE.md §4 | Medium | Covered |
| R9 | `cat_equipment` used to reference another user's cats or items | Equipment rows that point at someone else's grants | Insert/update `WITH CHECK user_id = auth.uid()`; composite foreign keys to the user's own `user_cats` and `user_items` | DATABASE.md §1.6, §3 | Low | Covered |
| R10 | Catalog tables written by users | Prices or thresholds changed for everyone | No write policies; changes only by migration | ADR-0024; DATABASE.md §1.5 | Medium | Covered |
| R11 | A policy uses `auth.uid()` without handling `NULL`. Supabase: without a signed-in user, `auth.uid()` returns `null` | A badly written policy matches rows for anonymous requests | Every policy and function checks `auth.uid() IS NOT NULL`; the `anon` role gets no table grants | Supabase RLS docs | High | Open (Phase 1 test) |
| R12 | Recursive or slow policies on `room_memberships` | Errors, or policies that are rewritten in a hurry and become wrong | Small `security definer` helper functions (e.g. "is the caller in this room") in a **non-exposed** schema (ADR-0027); `auth.uid()` wrapped in `select` for performance (Supabase RLS docs) | DATABASE.md §8; ADR-0027 | Medium | Covered (Phase 1 test) |

### 1.2 Database functions

| # | Threat | Impact | Mitigation | Covered by | Priority | Status |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | A `security definer` function trusts its input. Functions created by a migration are owned by `postgres`, which bypasses RLS | A caller changes another user's session, room or role | Every function checks `auth.uid()` itself (owner of the session, current member/owner/creator of the room). "Pinning the search_path doesn't change who can call the function" (Supabase) | DATABASE.md §5 | High | Open (Phase 1 tests, §3) |
| F2 | `search_path` hijacking in a `security definer` function | A user-created object is called with the owner's privileges | `search_path = ''` and schema-qualified names in every `security definer` function (Supabase); PostgreSQL: exclude schemas writable by untrusted users, `pg_temp` last | Supabase / PostgreSQL docs | High | Open (Phase 1 test) |
| F3 | Functions executable by everyone. PostgreSQL grants `EXECUTE` to `PUBLIC` by default for new functions | `anon` calls write functions; internal helpers (reward check) are called directly | Revoke default `EXECUTE` from `PUBLIC` and `anon`; grant to `authenticated` only for the API functions; internal functions (reward check, helpers) not granted at all. One exception: `is_username_available` is granted to `anon` (S7) | ADR-0027, ADR-0033; PostgreSQL / Supabase docs | High | Covered (Phase 1 test) |
| F4 | `security definer` functions in an exposed schema are callable over the Data API "with the creator's privileges" (Supabase) | Internal functions become public API | API functions (DATABASE.md §5) are meant to be called; they stay in the exposed schema with their own checks. RLS helpers and the reward check go to a non-exposed schema | DATABASE.md §5, §8; ADR-0027 | High | Covered (Phase 1 test) |
| F5 | Race conditions: two joins past the member limit, two purchases past the balance, two tabs ending one session | Room over its limit; negative balance purchase; double reward | Row lock on the room in `join_room`; per-user lock in `buy_item`; unique index on `session_reward` | ADR-0008, ADR-0012, ADR-0021; DATABASE.md §3 | Medium | Covered |
| F6 | Role rules bypassed (demoting the creator-role holder, removing them, a non-creator deleting the room) | Takeover or loss of a room | Checks in `set_owner_role`, `remove_member`, `transfer_creator_role`, `delete_room`, `leave_room` | ADR-0014; DATABASE.md §5.5 | High | Covered (Phase 1 tests) |
| F7 | Error messages reveal data (e.g. "room exists but is full" for a wrong token) | Small information leak | Errors return codes mapped to i18n keys; a wrong token and a deleted room give the same error | ADR-0010; DATABASE.md §5 | Low | Open (Phase 1) |

### 1.3 Realtime: private channels and Presence

| # | Threat | Impact | Mitigation | Covered by | Priority | Status |
| --- | --- | --- | --- | --- | --- | --- |
| T1 | Public channels still allowed | Anyone who knows a room's channel name joins its Presence | Disable "Allow public access" in Realtime settings; clients connect with `private: true` (Supabase) | ADR-0017 | High | Open (Phase 1 setup) |
| T2 | Presence policy too wide on `realtime.messages` | Non-members see who is online, or appear online in a room | Policies for `extension = 'presence'` only, both listen and track, allowed when `realtime.topic()` names a room the caller is currently a member of | ADR-0017; DATABASE.md §4 | High | Open (Phase 1 test) |
| T3 | Broadcast left open | Members (or others) send arbitrary messages on the channel | No Broadcast insert policy, so nobody can send; Broadcast select only on the caller's own topic `user:<uid>`, matched exactly with `'user:' || auth.uid()`, needed for a channel that carries only Postgres Changes (ADR-0040). pgTAP: another user's `user:` topic and every insert except Presence on one's own room are refused | ADR-0006, ADR-0040 | Medium | Covered (P3-04) |
| T4 | Postgres Changes leak rows | Subscribers receive rows they cannot read | Supabase: records are "sent only to clients who are allowed to read them based on your RLS policies"; only tables in DATABASE.md §6 are published; `session_details`, `heartbeats` and other private tables are not | DATABASE.md §6 | High | Covered |
| T5 | Removed member keeps Presence | Sees who is online until the token expires | Authorization is checked on connect and cached until the JWT expires (Supabase) | ADR-0017 | Low | Accepted limitation (§2.3) |
| T7 | A member fakes Presence (a key or payload of another member; task 046-v2) | Another member of the same room looks online | Honest clients track only their own `auth.uid()` as the key; the UI ignores names in the payload; "studying" comes from session rows, not Presence. A policy cannot see the key: experiment E1 (task 053-v2) | ADR-0017 | Low | Accepted limitation (§2.6) |
| T6 | Realtime quota exhausted (free plan 2M messages/month) by spam | App stops updating live | Only a few tables published; heartbeats not published (ADR-0016); DELETE bound only on `room_memberships` (task 057) | ADR-0016, ADR-0017 | Low · 🚀 | Covered for friends; see S1 |

### 1.4 Invite links

| # | Threat | Impact | Mitigation | Covered by | Priority | Status |
| --- | --- | --- | --- | --- | --- | --- |
| I1 | Guessable token | Strangers join rooms | Token = **32 bytes** from `gen_random_bytes` (pgcrypto, "cryptographically strong random bytes"), URL-safe encoded (ADR-0027). Not a UUID: PostgreSQL documents `gen_random_uuid` as version 4 (random) but does not say "cryptographically" on the pages read | ADR-0014, ADR-0027; DATABASE.md §1.4 | Medium | Covered (pgcrypto checked in Phase 1) |
| I2 | Link shared further by a member | Unwanted people join | Intended: all members may share (ADR-0023). Owners regenerate the link; the old link stops at once; owners remove members; member limit | ADR-0012, ADR-0014, ADR-0023 | Low | Covered |
| I3 | Removed member rejoins with a re-shared link | Removal does not keep someone out | `remove_member` regenerates the link (task 052-v2, Q1 (a)); a ban record deferred (#48) | ADR-0023 | Low · 🚀 | Old link mitigated; re-shared link an accepted limitation (§2.2) |
| I4 | Token leaks from the URL (browser history, `Referer` header, screenshots) | Someone outside the group finds the link | Remove the token from the address bar after it is read — **brought forward to P3-06** (`/invite/<token>`, task 046-v2 K12); no referrer: `Referrer-Policy: no-referrer` is already sent (task 031). **Done in task 055:** the token moves to the tab's session storage (1 hour, removed on every outcome and on sign-out) and the history entry is replaced by `/invite`; e2e checks the address bar, the history length and that local storage never holds it. Not covered (assumption, not tested): the browser's global history may still list the first address | ADR-0027 | Low | Covered (P3-06, task 055) |
| I5 | Token brute force through `join_room` | Strangers find a room | 256-bit tokens make guessing impractical (I1); no rate limit needed for this | — | Low | Covered (ADR-0027) |

### 1.5 Keys and configuration

| # | Threat | Impact | Mitigation | Covered by | Priority | Status |
| --- | --- | --- | --- | --- | --- | --- |
| K1 | The secret (`service_role`) key reaches the browser or git. Supabase: it gives "full access to your project's data, bypassing Row Level Security"; "Never put one in a browser, a shipped application, or source control" | Total data exposure | The frontend uses only the **publishable** key and the project URL. The app has no server, so the secret key is not needed by the app at all | ADR-0001, ADR-0019 | High | Covered (Phase 1 check) |
| K2 | A secret is put in a `VITE_` variable. Vite: `VITE_` variables "will be exposed in client-side source code" | Secret shipped to every user | Only `VITE_SUPABASE_URL` and the publishable key use the `VITE_` prefix; nothing else is prefixed | Vite docs | High | Open (Phase 1 check) |
| K3 | `.env` files with real values committed | Keys in git history | Real values only in `.env.local` / `.env.*.local`, ignored with `*.local` in `.gitignore` (Vite); an `.env.example` without values is committed; CLAUDE.md already forbids committing secret files | Vite docs; CLAUDE.md | Medium | Open (Phase 1 setup) |
| K4 | Legacy `anon` / `service_role` keys stop working. Supabase is deprecating them "by the end of 2026" | App breaks after the deprecation | Use the new `sb_publishable_…` key format from the start | Supabase API keys docs | Medium | Open (Phase 1 setup) |
| K5 | Account deletion needs the secret key (Supabase admin API) | A server component would be needed | Account deletion is a later phase; verify in Phase 1 whether a database function can delete the auth user (DATABASE.md §8). If not, the secret key lives only in a server-side function, never in the frontend | ADR-0026; DATABASE.md §8 | Low | Open (Phase 1 check) |

### 1.6 Chat, input validation and XSS

| # | Threat | Impact | Mitigation | Covered by | Priority | Status |
| --- | --- | --- | --- | --- | --- | --- |
| X1 | Script in a chat message, display name, room name or course name | Session token stolen from the browser, actions as the victim | React escapes values in JSX by default ("React DOM escapes any values embedded in JSX"). User text is always rendered as text; **`dangerouslySetInnerHTML` is never used for user content** (React: risk of XSS "if it's based on user data"). Links in chat are plain text | ADR-0019 | High | Open (Phase 1 rule) |
| X2 | Oversized or malformed input | Broken layout, large rows, Realtime load | Zod validates input in `data/` before it is sent (ADR-0015); the database enforces length limits: display name 1–30, room name 1–50, message 1–500 characters (#53; 500 since task 046-v2) | ADR-0015; DATABASE.md §3 | Medium | Covered |
| X3 | Client-side validation bypassed (direct API calls) | Invalid data stored | Zod is a convenience; the database `CHECK` constraints and function checks are the real limits | DATABASE.md §3 | Medium | Covered |
| X4 | Missing browser security headers (Content-Security-Policy, etc.) | XSS has more impact (the session is in localStorage); clickjacking | Done before the first deploy (task 031, brought forward from P5-08): `dist/_headers` generated at build time by `securityHeaders.ts` — CSP (`'self'` only, plus the build's Supabase URL over https and wss, self-hosted fonts, `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`. The e2e suite runs on a production build with these headers (`npm run test:e2e:preview`, also in CI) and every test fails on a `securitypolicyviolation` event (`e2e/fixtures.ts`, task 032); `tools/check-bundle.mjs` checks the file. No `'unsafe-eval'`: Zod runs without its JIT (`z.config({ jitless: true })`, `src/data/zodConfig.ts`, task 032) | ADR-0027; OPEN_QUESTIONS #9 | Low | Covered (check on the deployed app: DEPLOYMENT.md §5) |

### 1.7 Spam, rate limits and accounts

| # | Threat | Impact | Mitigation | Covered by | Priority | Status |
| --- | --- | --- | --- | --- | --- | --- |
| S1 | Chat or RPC spam. The Supabase rate-limit page covers only Auth endpoints; no default limit for database requests was found **[not verified]** | Annoyance, Realtime quota use, database load | Friend group: no limit. 🚀 Per-user limits in the database (e.g. messages per minute), which means chat inserts move into a function | ADR-0027 | Low · 🚀 | Open (🚀) |
| S2 | Mass sign-ups or sign-in attempts | Fake accounts, password guessing | Supabase Auth limits per IP by default (e.g. sign-up/sign-in "30 requests per 5 minutes"; token endpoint 150 per 5 minutes). Passwords: at least 8 characters with a letter and a digit, "Secure password change" on (task 031; the same rules in Zod and `config.toml`). 🚀 Review bot protection and leaked-password protection (Pro plan) before launch | ADR-0027; Supabase rate-limit docs | Low · 🚀 | Covered for friends; Open (🚀) |
| S3 | Room creation or join spam | Many rooms or channels per user | Member limit 1–20 and at most 10 open memberships per user, checked in the database (task 046-v2) | ADR-0012, ADR-0017, ADR-0038 | Low · 🚀 | Open (P3-02, P3-03) |
| S4 | Accounts with someone else's email (no verification) | Impersonation by email address | Friend group: email confirmation **off** (ADR-0027), because the built-in email service "will refuse to deliver messages to addresses that are not part of the project's team" and sends about 2 per hour; 🚀 before launch — custom SMTP and confirmation **on**. Supabase warns: "Do not disable email confirmations under pressure" | ADR-0027 | Low · 🚀 | Accepted for friends; Open (🚀) |
| S5 | Display name impersonation (a friend picks another friend's name) | Confusion inside a room | Friends know each other; not handled | — | Low | Accepted (not listed in §2; social, not technical) |
| S6 | A stranger finds the URL and signs up during the friend stage | An unknown account with an unconfirmed email (it sees only its own data; rooms need an invite link) | The URL is shared with friends only; once they have signed up, the user turns off new sign-ups on the hosted project (Supabase dashboard, Auth settings). The CLI's `config.toml` documents the switch (`enable_signup`): "Existing users can still sign in." Sign-ups reopen only in Phase 5, with email confirmation | ADR-0031 | Medium | Open (P1-03b, P1-14) |
| S7 | Username enumeration through `is_username_available` (callable without signing in) | Someone learns whether a username exists | Returns only `true`/`false`; usernames are public to roommates and are not sign-in names; Supabase's default per-IP limits. 🚀 Review with the other rate limits before launch | ADR-0033 | Low · 🚀 | Accepted for friends |
| S8 | Email enumeration through sign-up (security review F-2, task 030) | Someone learns whether an email has an account: a sign-up with a registered email answers `user_already_exists` | Known limitation (§2.4): accepted while email confirmation is off; with confirmation on (Phase 5) Supabase is expected to hide the case **[not verified]** | ADR-0031 | Low · 🚀 | Accepted for friends |
| S9 | Storage exhaustion: a signed-up user inserts courses, tasks or sessions in a loop (security review F-8) | The free-plan database fills up and becomes read-only for everyone | Sign-ups closed after the friends (S6); 🚀 per-user row limits in P5-07 | ADR-0031 | Low · 🚀 | Open (P5-07) |

### 1.8 Other

| # | Threat | Impact | Mitigation | Covered by | Priority | Status |
| --- | --- | --- | --- | --- | --- | --- |
| O1 | Hosted database changed by hand, drifting from tested migrations | An untested policy reaches production | The hosted database is never changed directly; only migrations (ADR-0018) | ADR-0018 | Medium | Covered |
| O2 | Privacy and legal duties (GDPR/KVKK-like rules, age policy) | Legal risk with public users | 🚀 Reviewed before public release | OPEN_QUESTIONS #32 | 🚀 | Open (#32) |

---

## 2. Accepted limitations

Known gaps that are acceptable for the friend-group stage. Each is a design consequence,
not a bug.

### 2.1 Session times outside a membership interval can be visible — no longer applies

**Resolved in task 047 (ADR-0039, K17):** roommates read only the running session; finished
sessions reach them only as minutes from a SQL function. The text below is kept as history.

RLS filters whole rows, not parts of rows (ADR-0016). A roommate can read a session that
**overlaps** a membership interval (DATABASE.md §4, note 1). If a session started before
the user joined the room (or ended after a member left), the roommate sees its **full**
start and end, including the part outside the interval. Room statistics still clip the
time (ADR-0005), so totals are correct; only the raw times are visible.

- **Why accepted:** only time data is exposed, never courses or tasks (ADR-0006), and only
  for a session that overlaps a real shared membership.
- **If it must be fixed later:** room statistics would read sessions through a function
  that returns clipped intervals instead of raw rows.

### 2.2 A removed member can come back (#48)

A removal regenerates the invite link (task 052-v2, Q1 (a)), so the copy the removed user
already has stops working at once (pgTAP and integration race I8, task 052). Because all
members can see and share the new link (ADR-0023), a removed user can still rejoin if
someone gives it to them; a ban record is deferred (#48).

- **Why accepted:** in a friend group, removal is rare and social pressure works.
- **Before public launch:** decide #48 (ban record or another mechanism). 🚀

### 2.3 Presence after removal, until the JWT expires

Realtime checks private-channel authorization when the user connects and caches it for the
connection; a removed user keeps receiving messages "until their JWT expires or a new one
is sent" (Supabase). Postgres Changes rows (sessions, chat) follow RLS per change, so only
**Presence** (who is online) keeps flowing (ADR-0017). The removed user may also keep
appearing online in the room for that time.

- **How long:** the access-token lifetime. Supabase's default is 1 hour, and it recommends
  that "Most applications should use the default expiration time of 1 hour" and not going
  below 5 minutes. The 1-hour default is kept (ADR-0027).
- **Why accepted:** only online/offline status, for at most one token lifetime.
- Postgres Changes "authorizes every event against each subscriber" (Supabase,
  Postgres Changes page, read 2026-12-04).
- **Shortened for honest clients (task 053-v3, R5 (b)):** when the client learns of its
  removal (its own membership row, K6), it removes the room channel and refreshes the
  session. Experiment E5 showed that a new token makes Realtime close the channel with "no
  permission" and refuse a rejoin. A modified client keeps Presence until the JWT expires.

### 2.4 Whether an email is registered can be learned (S8)

The sign-up API answers `user_already_exists` for an email that has an account (verified
on the local stack in the security review, task 030). Anyone can test an address.

- **Why accepted:** the friend group knows each other's emails; sign-ups are closed after
  they join (S6), and the Auth API's per-IP limits slow bulk checks.
- **Before public launch:** with email confirmation on (Phase 5), check what the sign-up
  answers for a registered email. 🚀

### 2.5 The sign-up API returns raw database errors (security review F-4)

When the sign-up trigger refuses a username (format, reserved, taken), the Auth API's
answer contains the database error: table and constraint names and the id that would have
been created (verified on the local stack, task 030). No other user's data is in it.

- **Why accepted:** the app never shows it — `src/data/auth/authErrors.ts` maps every Auth
  error to an i18n key (UI_UX.md §5); only someone calling the API directly sees it, and
  the schema is in this repository anyway.
- **If it must be fixed later:** `private.handle_new_user` raises one generic error for any
  invalid metadata.

### 2.6 A member can fake their own Presence payload (T7)

Presence lets a client track any payload, and the presence key is also chosen by the
client. A member of a room could therefore make another member of that room look online
(or show a wrong name). Honest clients set the key to their own `auth.uid()` and the UI
ignores names in the payload, so only a deliberately modified client can do this, and
only inside a room the faker belongs to.

- **Why accepted:** decided by the user in task 046-v2; only members of the same room are
  affected, and they are friends. "Studying" is not affected: it comes from session rows
  (RLS), not from Presence.
- **Checked in P3-04 (experiment E1, task 053-v2, local Realtime v2.174.5):** a policy on
  `realtime.messages` cannot tie the presence key to `auth.uid()`. When a channel joins, the
  policy sees only `topic` and `extension`; `payload` and `event` are empty. A member joined
  with another member's key and tracked it. The limitation stays (R4 not applied).

### 2.7 Delete events reach every subscriber of a table (R3, task 053-v3)

Realtime "doesn't apply RLS policies to DELETE events" (Supabase, Postgres Changes page, read
2026-12-04). On an RLS table, a delete event holds only the primary key.

What leaks: every client subscribed to `sessions`, `session_pauses` or `room_memberships`
receives the random UUID of a deleted row, even if it never could read that row. In
experiment E3 (task 053-v2), a stranger received the id of a session deleted from history.
`room_messages` rows are never deleted on their own; they go only when the room is deleted,
which also deletes its memberships.

- **Why accepted:** chosen by the user (task 053-v2, R3 (a)). Only random ids leak, with no
  owner, time or content, plus the fact that something was deleted.
- **Client rule:** a delete event is used only to match an id the client already holds, such
  as its own membership ids (a deleted room). An unknown id is ignored.
- **If it must be fixed later:** stop publishing the table, and learn about deletions by
  refetching.
- **Client bindings (task 057):** the client subscribes to DELETE only on
  `room_memberships`. It has no DELETE binding on `sessions` or `session_pauses`, so those
  ids still leave the server only for a client that subscribes on purpose, and honest
  clients spend no Realtime messages on them (T6).

### 2.8 Other members see a removal only after a refetch (task 057-v3) — resolved

**Resolved in task 058 (ADR-0041):** the read policy on `room_memberships` keeps a closed
row readable by the room's current members for 1 minute after `left_at`, so Realtime
delivers the closing UPDATE to them (leaving too). What they can read in that minute: the
row's user id, room id, role and times, which they could already read while it was open;
nothing about the former member's profile or sessions (their own policies). The text below
is kept as history.

When an owner removes a member, the membership row is closed (`left_at` set). The other
members can read only open membership rows (task 048 Q3), so Postgres Changes, which checks
RLS per event, does not deliver that update to them. Their room page keeps showing the
removed member until it refetches (window focus or reload). The removed member's own client
is told (K6, R5 (b)).

- **What leaks:** nothing; the gap is only a stale list.
- **Why accepted:** decided by the user in task 057-v3; removal is rare in a friend group,
  and a removed member's sessions stop being readable for the others at once (RLS), so no
  time data keeps flowing.
- **To be reconsidered in P3-08** (room settings), where removal is built.

---

## 3. Phase 1 security checklist (pgTAP)

Run with `supabase test db` (ADR-0018). Each line is one or more tests. Tests run as a
signed-in user, as a second user, and as `anon`.

### 3.1 Whole schema

- [x] Every table in the exposed schema has RLS enabled (R1). Test since P1-03
      (`supabase/tests/database_base_test.sql`); it covers every later table automatically.
- [x] `anon` has no table privileges and cannot execute any function (R11, F3). P1-03: default
      privileges and tests for `public` and `private`; P1-03b: no default grants to `anon`,
      `authenticated` or `service_role` in `public` (explicit grants per table and function).
      Tests (checked in task 031): functions — whole schema, `database_base_test.sql` (the
      one exception, `is_username_available`, in `profiles_and_settings_test.sql`); tables —
      per table: `courses_and_tasks_test.sql` and `sessions_test.sql` (select, insert,
      update, delete), `profiles_and_settings_test.sql` (reading refused). A whole-schema
      table test was added in task 045 (`whole_schema_security_test.sql`: no table, view,
      sequence or column privilege for `anon` in `public` and `private`, and
      `is_username_available` is the only function it can execute).
- [x] Every `security definer` function has `search_path = ''` (F2). **Tested for the whole
      schema** in task 045 (`whole_schema_security_test.sql`: every `security definer`
      function in `public` and `private`, 20 on 2026-12-03). Before that, partly tested: the
      four timer functions (`timer_functions_test.sql`) and the P2-01 wrappers
      `get_daily_minutes`, `get_streak`, `get_today` and their `private` core functions
      (`daily_minutes_and_streak_test.sql`, task 034). The P1-04 functions (sign-up
      trigger, `is_username_available`, the `profiles`/`user_settings` triggers) have it in
      the migration and were checked in the security review (task 030).
- [x] No function is executable by `PUBLIC`; only API functions are executable by
      `authenticated` (F3, F4). P1-03: no `PUBLIC`/`anon` execute in `public` and `private`
      (default privileges + test, `database_base_test.sql`). No function in `private` is
      executable by `authenticated` (`profiles_and_settings_test.sql`,
      `timer_functions_test.sql`, `daily_minutes_and_streak_test.sql`: P2-01's
      `user_timezone`, `daily_study_seconds`, `streak` not executable by `PUBLIC`, `anon`
      or `authenticated`, and a call as `authenticated` fails with `42501`); the API
      functions in `public` are granted one by one and tested in their own files.
      **Exception (task 046-v2, K15; from P3-01):** the RLS helpers in `private` that room
      policies call may be executable by `authenticated`, only if they take no parameter
      for the user being checked (the caller is always `auth.uid()`), return only a
      boolean about the caller, and are listed by name in a pgTAP test that fails when any
      other `private` function becomes executable by `authenticated`. **Implemented in
      P3-01 (task 048):** `private.is_room_member`, `private.shares_room_with`; the list
      and a probe are in `whole_schema_security_test.sql`.
- [ ] RLS helper functions and the reward check live in the non-exposed schema (F4, ADR-0027).
      Every helper is in `private`; only the two K15 RLS helpers are executable (tested,
      task 048); the reward check comes in Phase 4.
- [x] The Realtime publication contains exactly the tables in DATABASE.md §6 (T4). Task 053
      (`realtime_test.sql`); live: a subscription to an unpublished table is refused
      (`tests/integration/realtime.test.ts`, RT5).

### 3.2 Table access (DATABASE.md §4)

- [ ] `user_settings`, `session_details`, `heartbeats`, `courses`, `tasks`, `user_cats`,
      `user_items`, `user_achievements`, `cat_equipment`, `coin_transactions`: another
      user reads **zero** rows (R2, R3, R8).
- [x] `profiles`: a roommate reads the username and display name; a stranger and a former roommate read
      nothing (R4, ADR-0014). `created_at` is not readable through the API (task 048,
      `rooms_rls_test.sql`).
- [x] `sessions`, `session_pauses`: a current roommate reads only the owner's **active**
      session and its pauses; no finished session; a former roommate and a stranger read
      nothing (R5, ADR-0039, task 047). Tested in task 048, also that an ended session
      disappears at once and that `session_details` stays unreadable.
- [x] `rooms`: a non-member cannot read the row or its `invite_token` (R6). Task 048.
- [x] `room_memberships`: current members read the room's **open** rows (former members'
      rows not, task 048-v2, Q3); a user reads their own rows, also after leaving or being
      removed (task 046-v2, K6); others read nothing. Task 048. **Changed in task 058
      (ADR-0041):** a closed row stays readable by the room's current members for 1 minute
      after `left_at` (59 s yes, 60 s no); a stranger still reads nothing, and the former
      member reads only their own rows (`room_settings_test.sql`).
- [x] `room_messages`: a non-member cannot read or insert; a member cannot insert with
      another `user_id`; `created_at` cannot be set by the client; nobody can update or
      delete (R7, #54). Task 048: `user_id` has no insert grant (default `auth.uid()`).
- [ ] Direct insert, update or delete is refused on every table marked "nobody" in §4 of
      DATABASE.md, including `sessions`, `coin_transactions` and the catalog (R8, R10).
- [ ] `cat_equipment`: cannot reference a cat or item the user does not own, or an item in
      the wrong slot (R9).
- [x] `realtime.messages`: a member can listen and track Presence on their room's topic; a
      non-member and a former member cannot; Broadcast is refused (T2, T3). Task 053
      (`realtime_test.sql`): also the exact `user:<uid>` topic (ADR-0040), another user's
      topic, every insert other than Presence, and anon. Live: RT1, RT2, RT6.

### 3.3 Functions (DATABASE.md §5)

- [ ] Every API function refuses a call without `auth.uid()` (F1, R11).
- [ ] `edit_session`, `delete_session`: refused for another user's session and for an
      active session; `ended_at` after `now()` refused (#57); overlap gives `23P01`.
- [ ] `end_session` twice (two tabs): one `session_reward` only (F5).
- [ ] `edit_session` keeps the session's ledger sum equal to `floor(minutes ÷ 2)`;
      `delete_session` brings it to 0 (ADR-0021, #52).
- [ ] `buy_item`: refused with a negative balance or a balance below the price; two
      parallel purchases cannot both pass (F5).
- [x] `get_invite_room_name`: returns only the name; wrong token and deleted room give the
      same error (F7). Task 050: also a malformed and a regenerated token; the room id only
      for a current member (`room_functions_test.sql`).
- [x] `pause_session` with `at`: refused unless `at` is a work-phase end of the caller's
      Pomodoro session and not in the future (#68). Covered by `timer_functions_test.sql`
      (P1-10): a future phase end, a time 1 minute before and 2 seconds after the phase end
      and the click time are refused (`invalid_pause_time`); the phase end is counted from
      the last "Continue", not the session start; `at` is required in Pomodoro
      (`pause_time_required`) and refused in free mode (`pause_time_not_allowed`); the
      function takes no session id and acts only on the caller's own active session
      (another user's calls leave no pause). Checked by reading the tests in task 033-v2 and
      by running them on the local stack in task 034 (`npm run test:db`: all 7 files and 356
      tests passed, `timer_functions_test.sql` included).
- [x] `join_room`: wrong token and deleted room give the same error (F7); a full room is
      refused; two parallel joins cannot exceed the limit (F5). Task 050: the token is checked
      before the room and user limits; parallel joins and the 10-room limit in
      `tests/integration/roomRaces.test.ts`, with a mutation check that removes the locks.
- [ ] `regenerate_invite_link`, `set_member_limit`, `remove_member`, `set_owner_role`:
      refused for members (`regenerate_invite_link`: done in task 050; the rest in P3-03); the creator-role holder cannot be removed or demoted (F6).
- [ ] `transfer_creator_role`, `delete_room`: refused for everyone except the creator-role
      holder (F6).
- [x] `leave_room`: the creator-role holder cannot leave without naming a new holder while
      others remain; the last member's leave deletes the room (ADR-0014). Task 050, also
      the last two members leaving at once (integration).
- [ ] Reward check is not callable directly by `authenticated` (F3).

### 3.4 Setup checks (not pgTAP)

- [x] Realtime "Allow public access" is disabled on the hosted project (T1). Done in P1-03b
      (dashboard: Realtime → Settings → "Allow public access to channels"). The dashboard
      then warns that `realtime.messages` has no RLS policies: correct until Phase 3, whose
      migration adds them (ADR-0017); never add them with the dashboard's "Create policy".
- [x] The frontend bundle contains no secret key; only `VITE_SUPABASE_URL` and the
      publishable key are `VITE_` variables (K1, K2). Checked automatically since P1-14
      (task 029): `src/security.test.ts` (only the two `VITE_` names in `src/`) and
      `tools/check-bundle.mjs` on `dist/` (no `sb_secret_…`, no JWT) in CI and in
      `npm run deploy`, which stops if the check fails. The hosted build passed it in the
      first deploy (reported by the user, task 029-v2, 2026-12-02).
- [x] `*.local` is in `.gitignore`; `.env.example` has no real values (K3) —
      `src/security.test.ts` (P1-14).
- [x] The new key format is used: the frontend has only the publishable key
      (`sb_publishable_…`); legacy `anon` / `service_role` keys are not used (K4, ADR-0027) —
      exactly one `sb_publishable_…` and no JWT in `dist/` (`tools/check-bundle.mjs`, P1-14).
- [x] No `dangerouslySetInnerHTML` with user content (a lint rule or a code search) (X1) —
      a code search in `src/security.test.ts` (none at all, P1-14).
- [x] `pgcrypto` (`gen_random_bytes`) is available on the local stack (verified in P1-01,
      task 013) and the hosted project (pgcrypto 1.3 in schema `extensions`, P1-03b, task
      017) (I1, ADR-0027).
- [ ] New sign-ups are turned off on the hosted project once the friends have signed up,
      and a new sign-up is refused; the local stack keeps sign-ups on for tests (S6,
      ADR-0031, P1-14). Where (located in P1-03b): Authentication → Sign In / Providers →
      "Allow new users to sign up" → off → Save. **State on 2026-12-02:** sign-ups are
      **closed** after the user's own first sign-up (reported by the user, task 029-v2, 2026-12-02); with sign-ups closed, a new
      sign-up in a private window was refused and the user's own sign-in worked (reported by
      the user, task 029-v3). The friends have not signed up yet. **When needed** (not an open step since task 045):
      sign-ups are opened for a short time and closed again (ADR-0035, DEPLOYMENT.md §6),
      then a new sign-up is checked to be refused. This item is ticked after that.
- [x] Hosted password rules (task 031, security review F-5): minimum password length **8**
      and password requirements **"Letters and digits"** in the Email provider settings
      (DEPLOYMENT.md §4; labels [not verified]). The same rules are in `config.toml` and the
      sign-up form (`PASSWORD_MIN`, Zod). Done by the user before the first hosted sign-up (reported by the user, task 029-v2, 2026-12-02).
- [x] Hosted "Secure password change" on (task 031, security review F-6), same place;
      `secure_password_change = true` in `config.toml`. Done by the user (reported by the user, task 029-v2, 2026-12-02).
- [x] The deployed app sends the security headers on `/` and on a deep link such as
      `/courses` (X4; DEPLOYMENT.md §5), and DevTools shows no CSP entry in Console or Issues
      after the Zod fix (task 032) (reported by the user, task 029-v2, 2026-12-02).
- [x] Hosted Auth settings (P1-03b, ADR-0027): Email → "Confirm email" off; access token
      expiry 3600 s (Authentication → Sessions); Data API "Automatically expose new tables"
      off (Integrations → Data API → Settings).

---

## Sources

Read on 2026-11-22.

- PostgreSQL — [CREATE FUNCTION: Writing SECURITY DEFINER Functions Safely](https://www.postgresql.org/docs/current/sql-createfunction.html)
- PostgreSQL — [UUID functions](https://www.postgresql.org/docs/current/functions-uuid.html), [pgcrypto](https://www.postgresql.org/docs/current/pgcrypto.html)
- Supabase — [Database functions](https://supabase.com/docs/guides/database/functions)
- Supabase — [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- Supabase — [Realtime Authorization](https://supabase.com/docs/guides/realtime/authorization)
- Supabase — [API keys](https://supabase.com/docs/guides/api/api-keys)
- Supabase — [User sessions](https://supabase.com/docs/guides/auth/sessions)
- Supabase — [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)
- Supabase — [Password-based auth](https://supabase.com/docs/guides/auth/passwords), [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- Vite — [Env variables and modes](https://vite.dev/guide/env-and-mode)
- React — [Introducing JSX: JSX prevents injection attacks](https://legacy.reactjs.org/docs/introducing-jsx.html) (legacy site), [Common components: dangerouslySetInnerHTML](https://react.dev/reference/react-dom/components/common)
