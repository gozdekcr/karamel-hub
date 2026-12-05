# Database design

Last updated: 2026-12-02 (task 031: extensions rule; task 027: `server_time`; task 025: timer functions; task 024: sessions; task 022: courses and tasks limits; task 019: usernames, ADR-0033) · Phase 0 · **Status: draft for review (task 007)**

This is a design document. It contains no SQL and no migrations; those are written in
Phase 1 (ADR-0018). It is based only on Accepted ADRs and [CURRENT_STATE.md](CURRENT_STATE.md).
Design decisions that no ADR made were proposed in task 007 and accepted by the user in
task 007-v2 (former OPEN_QUESTIONS #49–#58); they carry their number, e.g. (#53). Security analysis (threats, attack
scenarios) belongs in `SECURITY.md`; this document only has the access table (§4).

Labels: **[not verified]** = a technical assumption to check in Phase 1.

## Contents

1. [Tables](#1-tables)
2. [Relationship diagram](#2-relationship-diagram)
3. [Constraints](#3-constraints)
4. [Access table (RLS)](#4-access-table-rls)
5. [Database functions](#5-database-functions)
6. [Realtime](#6-realtime)
7. [Computed values](#7-computed-values)
8. [Design notes and assumptions](#8-design-notes-and-assumptions)

## Conventions

- **Extensions always go into the `extensions` schema, never `public`** (task 031, security
  review F-13): `create extension … with schema extensions` in a migration, and the same
  choice in the dashboard. Objects that Supabase's own role creates in `public` get every
  privilege for `anon` and `authenticated` by default (seen in `pg_default_acl` on the local
  stack), so an extension's tables or functions in `public` would bypass the explicit grants
  below.
- **Platform:** Supabase PostgreSQL (ADR-0001). Users come from Supabase Auth
  (`auth.users`); every user-owned table references `auth.users(id)` with
  **on delete cascade**, so deleting the account removes the user's rows (ADR-0026) once
  the account-deletion function has handed over roles (§5.5).
- **Types:** `uuid` ids (`gen_random_uuid()`), `timestamptz` for every point in time,
  `int` for minutes and coins, `text` with `CHECK` constraints instead of enum types (so
  values can be added in a migration without `ALTER TYPE`).
- **Server time:** every timestamp that the timer depends on is set by the database with
  `now()`, never sent by the client (ADR-0003). Edited and manual sessions are the
  exception: the user chooses those times (ADR-0007).
- **Writes go through functions.** Tables that hold timer, room, role or reward data are
  read directly but written only by database functions (§5), so every rule is checked in
  one place (ADR-0001, ADR-0008, ADR-0014). Direct writes are allowed only where no rule
  depends on them (marked in §4).
- **Names of catalog entries** are i18n keys, not stored text (ADR-0010).
- **Grants are explicit** (task 017-v2). New tables, sequences and functions in `public` give
  no rights to `anon`, `authenticated` or `service_role` by default, locally and on the hosted
  project (created with "Automatically expose new tables" off). Each table migration grants
  what the access table (§4) needs, e.g. `grant select, insert, update, delete on table
  public.<table> to authenticated`; RLS then decides the rows. Each API function (§5) gets
  `grant execute … to authenticated`. `anon` gets nothing.
- **RLS is for security, not a filter** (task 049). Every query that reads the user's own
  data carries an explicit user filter (`.eq('user_id', await requireUserId())`, helper in
  `src/data/currentUser.ts`), also where RLS allows only the user's own rows today: a later
  policy may open the table to others, as P3-01 did for `profiles`, `sessions` and
  `session_pauses` (roommates). Unit tests with the fake client
  (`src/data/testing/fakeSupabase.ts`, `src/data/ownDataFilters.test.ts`) check the filter.

---

## 1. Tables

Nullable: **no** = `NOT NULL`, **yes** = may be `NULL`.

### 1.1 Users

#### `profiles` — public part of a user (ADR-0025, ADR-0033, ADR-0014)

Holds **only the username and the display name**. Room members can read it; former members
and strangers cannot (ADR-0014: you see another user only if you share a room). Through
the API, everyone reads only `user_id`, `username` and `display_name` (column grant);
`created_at` is not readable (task 048-v2).

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `user_id` | `uuid` | no | PK; FK → `auth.users.id`, on delete cascade |
| `username` | `text` | no | Unique; stored in lower case; 3–20 characters, `a-z 0-9 _ .`, no dot at the start or end, no two dots in a row; not a reserved name (ADR-0033) |
| `display_name` | `text` | no | 1–30 characters after trimming (#53); starts equal to the username (ADR-0033) |
| `created_at` | `timestamptz` | no | default `now()` |

Created together with `user_settings` when the user signs up, by the trigger
`on_auth_user_created` on `auth.users` (§5.6, ADR-0033). Reserved usernames are rows in
`private.reserved_usernames` (not exposed), loaded by migrations.

#### `user_settings` — private settings (ADR-0025)

Only the owner reads it.

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `user_id` | `uuid` | no | PK; FK → `auth.users.id`, on delete cascade |
| `daily_goal_minutes` | `int` | yes | Optional, no default (ADR-0025); 1–1,440 when set (task 033-v2; checked since P2-03, migration `goal_bounds`) |
| `weekly_goal_minutes` | `int` | yes | Optional, no default; 1–10,080 when set (task 033-v2; checked since P2-03); may be smaller than the daily goal (task 036-v2); week = ADR-0022 calendar week |
| `timezone` | `text` | no | IANA name, e.g. `Europe/Istanbul`. Initial value from the browser at sign-up (#56); `UTC` if missing or invalid (ADR-0033) |
| `language` | `text` | no | `tr` or `en` (ADR-0010). Initial value from the browser at sign-up (#56); `tr` if missing or invalid (ADR-0033) |
| `updated_at` | `timestamptz` | no | Set to `now()` by a trigger on every write |

### 1.2 Timer and sessions

The split follows ADR-0016: `sessions` and `session_pauses` hold **only user and time
data** and are readable by roommates; everything private about a session is in
`session_details`, readable only by the owner.

#### `sessions` — one study session (ADR-0003, ADR-0007, ADR-0011, ADR-0016)

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `user_id` | `uuid` | no | FK → `auth.users.id`, on delete cascade |
| `started_at` | `timestamptz` | no | Server time when started; user-chosen when edited or added manually |
| `ended_at` | `timestamptz` | yes | `NULL` = active session |
| `is_manual` | `bool` | no | `true` for sessions added by hand (ADR-0007); default `false` |
| `created_at` | `timestamptz` | no | default `now()` |
| `updated_at` | `timestamptz` | no | Changes on edit |

No `room_id` (ADR-0003). No mode, course or task (ADR-0016; they are in
`session_details`).

#### `session_pauses` — pause segments (ADR-0003, ADR-0016)

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `session_id` | `uuid` | no | FK → `sessions.id`, on delete cascade |
| `user_id` | `uuid` | no | Copy of the session's user, for access checks and constraints |
| `started_at` | `timestamptz` | no | |
| `ended_at` | `timestamptz` | yes | `NULL` = the session is paused now |

Pomodoro breaks are stored as pause segments, so break time is not study time and earns
no coins (#50).

#### `session_details` — private part of a session (ADR-0016)

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `session_id` | `uuid` | no | PK; FK → `sessions.id`, on delete cascade |
| `user_id` | `uuid` | no | Owner, for access checks |
| `mode` | `text` | no | `pomodoro` or `free` (ADR-0003) |
| `course_id` | `uuid` | yes | FK → `courses.id`, on delete set null (#49) |
| `task_id` | `uuid` | yes | FK → `tasks.id`, on delete set null (#49) |

`mode` is kept here, not in `sessions`, because ADR-0016 allows only user and time data in
the room-readable table (accepted in task 007-v2).

#### `heartbeats` — "I am here" signal (ADR-0007, ADR-0016)

One row per user. **Not in the Realtime publication** (ADR-0016). No index on
`last_seen_at`, so updates can be HOT updates (ADR-0016).

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `user_id` | `uuid` | no | PK; FK → `auth.users.id`, on delete cascade |
| `last_seen_at` | `timestamptz` | no | Server time of the last heartbeat (interval 60 s, ADR-0016) |

### 1.3 Courses and tasks (#49)

The brief lists course and task management, and ADR-0016 says course and task links are
private. Both are owner-only; a session's private details hold an optional course and task.

#### `courses`

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `user_id` | `uuid` | no | FK → `auth.users.id`, on delete cascade |
| `name` | `text` | no | User content, not translated (ADR-0010). 1–50 characters, trimmed; unique per user without regard to case, archived courses included (task 022) |
| `archived_at` | `timestamptz` | yes | Hidden from pickers when set |
| `created_at` | `timestamptz` | no | |

#### `tasks`

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `user_id` | `uuid` | no | FK → `auth.users.id`, on delete cascade |
| `course_id` | `uuid` | yes | FK `(course_id, user_id)` → `courses(id, user_id)`, on delete set null (`course_id` only), so the course is the same user's (task 022) |
| `title` | `text` | no | 1–200 characters, trimmed (task 022) |
| `done_at` | `timestamptz` | yes | Set when completed |
| `created_at` | `timestamptz` | no | |

### 1.4 Rooms

#### `rooms` (ADR-0012, ADR-0014, ADR-0023)

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. Never used in invite links (ADR-0014) |
| `name` | `text` | no | Required, 1–50 characters after trimming (#53; trigger `rooms_before_write`) |
| `member_limit` | `int` | no | Chosen by the creator, changed by owners (ADR-0012); **1–20**, default 10 in the form (ADR-0038, task 046-v2) |
| `creator_id` | `uuid` | no | The creator-role holder (ADR-0014). FK → `auth.users.id` |
| `invite_token` | `text` | no | Secret, unguessable; unique. Replaced on regeneration (ADR-0014). 43 base64url characters = 32 random bytes, 256 bits (`CHECK`, task 048) |
| `created_at` | `timestamptz` | no | |

`creator_id` has no `on delete cascade`: account deletion hands the role over first
(ADR-0026, §5.5). An empty room is deleted (ADR-0014).

#### `room_memberships` — membership history (ADR-0005, ADR-0014)

Each row is one membership interval. A user who leaves and rejoins has several rows.

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `room_id` | `uuid` | no | FK → `rooms.id`, on delete cascade (ADR-0014: deleting a room removes its history) |
| `user_id` | `uuid` | no | FK → `auth.users.id`, on delete cascade (ADR-0026) |
| `role` | `text` | no | `owner` or `member` (ADR-0014). Meaningful only while the row is open |
| `joined_at` | `timestamptz` | no | Server time |
| `left_at` | `timestamptz` | yes | `NULL` = current member. `left_at >= joined_at`; equal is an empty interval, counted as 0 (task 048-v2, Q2) |

A removal regenerates the invite link (task 052-v2, Q1 (a)), so the removed user's copy
stops working. A ban record is still **deferred** (#48); no table is designed for it.

#### `room_messages` — room chat (ADR-0006)

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `room_id` | `uuid` | no | FK → `rooms.id`, on delete cascade (ADR-0014) |
| `user_id` | `uuid` | no | Author; FK → `auth.users.id`, on delete cascade (ADR-0026). Default `auth.uid()`; the client cannot send it (no insert grant on the column, task 048-v2, Q4) |
| `body` | `text` | no | User content, not translated. **1–500 characters** (task 046-v2, K11; was 1–1,000 in #53) |
| `created_at` | `timestamptz` | no | Server time: the trigger `room_messages_before_insert` sets `now()` and trims `body` (SECURITY.md R7) |

Current members see the room's whole history, including messages from before they joined.
**This is deliberate (task 048-v2).** A former member reads none of it, their own messages
included. The client loads the latest 50 and older ones on request (index `(room_id,
created_at desc, id desc)`, UI round 1, U12).
Messages cannot be edited or deleted in the first version (#54).

### 1.5 Gamification catalog (ADR-0020, ADR-0021, ADR-0024)

Read-only for users, readable by every signed-in user (ADR-0024). The primary key is the
i18n key suffix (e.g. `frog-hood` → `cats:items.frog-hood.name`, exact key format decided with
the i18n files).

#### `cats`

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `key` | `text` | no | PK |
| `unlock_type` | `text` | no | `signup`, `total_minutes` or `longest_streak_days` |
| `threshold` | `int` | yes | `NULL` for `signup`; otherwise `> 0` |
| `sort_order` | `int` | no | Display order |
| `eye_x` | `real` | no | Eye centre `ex`, in pixels of the 512×512 cat image |
| `eye_y` | `real` | no | Eye centre `ey` |
| `eye_distance` | `real` | no | `d`, distance between the eye centres; `> 0` |
| `skull_top_y` | `real` | no | Topmost cat pixel in the column `x = ex` |

The four landmark columns (ADR-0028) hold the cat landmarks of the automatic placement method
([assets README](assets/README.md#automatic-placement)). They are computed once per cat
when its art is added and inserted by the catalog migration. The chin is not stored: it is
`eye_y + 0.70 × eye_distance` (assets README).

#### `items`

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `key` | `text` | no | PK |
| `slot` | `text` | no | `head`, `eyes` or `neck` (ADR-0021) |
| `tier` | `text` | no | `easy`, `medium` or `hard` |
| `price` | `int` | no | `> 0` |
| `sort_order` | `int` | no | |
| `placement_type` | `text` | no | `hood`, `hat`, `bow` or `neck` |
| `width_factor` | `real` | no | Item width (for `hood`: face-opening width) in units of `d`; `> 0` |
| `vertical_offset` | `real` | no | Vertical offset in units of `d`; may be negative |
| `opening_center_x` | `real` | yes | Centre of a hood's face opening, in pixels of the item image. Set only for `hood` |
| `opening_center_y` | `real` | yes | Same, vertical. Set only for `hood` |
| `opening_width` | `real` | yes | Width of a hood's face opening, in pixels of the item image; `> 0`. Set only for `hood` |

Also unique on `(key, slot)`, so `cat_equipment` can check that an item is worn in its own
slot (§3).

The placement columns (ADR-0028) hold the item rules of the automatic placement method
([assets README](assets/README.md#automatic-placement)); the first-version values are in
that README. For `hood` items, the face opening ("the largest fully enclosed transparent
area", assets README) is measured once when the item's art is added and stored in the three
`opening_*` columns; like the cat landmarks, the values are inserted by the catalog
migration (ADR-0028).

#### `achievements`

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `key` | `text` | no | PK |
| `condition_type` | `text` | no | See below |
| `threshold` | `int` | no | `> 0`; minutes or count |
| `coins` | `int` | no | `BETWEEN 20 AND 75` (ADR-0021) |
| `sort_order` | `int` | no | |

Condition types needed for the five achievements:

| `condition_type` | Meaning | Used by |
| --- | --- | --- |
| `session_minutes` | One session with at least `threshold` minutes of study time | First step (25), Marathon (180) |
| `rooms_joined` | Joined or created at least `threshold` rooms | Team player (1) |
| `room_shared_minutes` | At least `threshold` minutes of shared time with others in one room | Better together (60) |
| `week_minutes` | At least `threshold` minutes in one calendar week (ADR-0022) | Star of the week (600) |

#### Catalog content (first version)

Loaded by a migration (values from ADR-0020 and ADR-0021):

| Table | Rows |
| --- | --- |
| `cats` | `karamel` (signup) — the only first-version cat (ADR-0028) |
| `items` | head: `red-gingham-bow` easy 50 · `pink-visor` easy 50 · `yellow-bucket-hat` easy 50 · `denim-cap` medium 150 · `plaid-beret` medium 150 · `plaid-bucket-hat` medium 200 · `frog-hood` hard 300 · `bunny-hood` hard 300 · `strawberry-bonnet` hard 350 · `sunflower-bonnet` hard 400; neck: `red-gingham-bandana` easy 50 · `bear-plaid-bandana` easy 50 · `lace-collar` medium 250 (ADR-0028) |
| `achievements` | `first_step` session_minutes 25, 20 coins · `team_player` rooms_joined 1, 30 · `better_together` room_shared_minutes 60, 50 · `marathon` session_minutes 180, 50 · `star_of_the_week` week_minutes 600, 75 |

Cat and item keys are the asset file names (`public/art/`, formerly `docs/assets/`; ADR-0028, ADR-0029). Achievement keys
are a naming suggestion only. The `total_minutes` and `longest_streak_days` unlock types
stay in the schema for later cats; no first-version cat uses them (ADR-0028).

#### How the catalog is loaded

- The rows are inserted by a **migration** in `supabase/migrations/` (ADR-0018, ADR-0024),
  not by `supabase/seed.sql`: seed data is for local development, while the catalog must
  exist on the hosted database too.
- A later change (new item, new price) is a **new migration** that inserts or updates rows.
  Rows that users already hold (`user_cats`, `user_items`, `user_achievements`) are never
  deleted; the foreign keys use `on delete restrict`.
- A price change does not change history: the ledger stores each entry's amount (ADR-0024).

### 1.6 Gamification grants and ledger (ADR-0008, ADR-0020, ADR-0021)

All rows here are written only by database functions (ADR-0008). Grants are permanent.

#### `user_cats`

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `user_id` | `uuid` | no | FK → `auth.users.id`, on delete cascade |
| `cat_key` | `text` | no | FK → `cats.key`, on delete restrict |
| `unlocked_at` | `timestamptz` | no | |

PK `(user_id, cat_key)`.

#### `user_items`

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `user_id` | `uuid` | no | FK → `auth.users.id`, on delete cascade |
| `item_key` | `text` | no | FK → `items.key`, on delete restrict |
| `purchased_at` | `timestamptz` | no | |

PK `(user_id, item_key)`.

#### `user_achievements`

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `user_id` | `uuid` | no | FK → `auth.users.id`, on delete cascade |
| `achievement_key` | `text` | no | FK → `achievements.key`, on delete restrict |
| `earned_at` | `timestamptz` | no | |

PK `(user_id, achievement_key)` — the unique constraint of ADR-0008.

#### `cat_equipment` — what each cat wears (ADR-0021)

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `user_id` | `uuid` | no | FK → `auth.users.id`, on delete cascade |
| `cat_key` | `text` | no | |
| `slot` | `text` | no | `head`, `eyes` or `neck` |
| `item_key` | `text` | no | |

PK `(user_id, cat_key, slot)`. Foreign keys: `(user_id, cat_key)` → `user_cats`,
`(user_id, item_key)` → `user_items`, `(item_key, slot)` → `items(key, slot)`.

#### `coin_transactions` — the ledger (ADR-0008, ADR-0021)

| Column | Type | Nullable | Notes |
| --- | --- | --- | --- |
| `id` | `bigint` | no | PK, identity |
| `user_id` | `uuid` | no | FK → `auth.users.id`, on delete cascade |
| `kind` | `text` | no | `session_reward`, `session_correction`, `achievement`, `purchase` |
| `amount` | `int` | no | Positive or negative; never `0` |
| `session_id` | `uuid` | yes | Set for `session_reward` and `session_correction` |
| `achievement_key` | `text` | yes | Set for `achievement`; FK → `achievements.key` |
| `item_key` | `text` | yes | Set for `purchase`; FK → `items.key` |
| `created_at` | `timestamptz` | no | default `now()` |

`session_id` has **no foreign key**: a user can delete a session (#52), and its ledger rows
stay, with a correction that brings the session's coins to 0 (§5.2).

No balance column (ADR-0008); the balance is computed (§7).

---

## 2. Relationship diagram

`auth.users` is Supabase's table. Catalog tables are on the right.

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : has
    AUTH_USERS ||--|| USER_SETTINGS : has
    AUTH_USERS ||--o| HEARTBEATS : sends
    AUTH_USERS ||--o{ SESSIONS : studies
    SESSIONS ||--o{ SESSION_PAUSES : "paused in"
    SESSIONS ||--|| SESSION_DETAILS : "private part"
    AUTH_USERS ||--o{ COURSES : owns
    COURSES ||--o{ TASKS : groups
    COURSES |o--o{ SESSION_DETAILS : "linked to"
    TASKS |o--o{ SESSION_DETAILS : "linked to"
    AUTH_USERS ||--o{ ROOM_MEMBERSHIPS : "member of"
    ROOMS ||--o{ ROOM_MEMBERSHIPS : has
    AUTH_USERS ||--o{ ROOMS : "holds creator role"
    ROOMS ||--o{ ROOM_MESSAGES : contains
    AUTH_USERS ||--o{ ROOM_MESSAGES : writes
    AUTH_USERS ||--o{ USER_CATS : unlocks
    CATS ||--o{ USER_CATS : "granted as"
    AUTH_USERS ||--o{ USER_ITEMS : buys
    ITEMS ||--o{ USER_ITEMS : "granted as"
    AUTH_USERS ||--o{ USER_ACHIEVEMENTS : earns
    ACHIEVEMENTS ||--o{ USER_ACHIEVEMENTS : "granted as"
    USER_CATS ||--o{ CAT_EQUIPMENT : wears
    USER_ITEMS ||--o{ CAT_EQUIPMENT : "worn as"
    AUTH_USERS ||--o{ COIN_TRANSACTIONS : "ledger of"
    SESSIONS |o--o{ COIN_TRANSACTIONS : "rewarded by"
    ACHIEVEMENTS |o--o{ COIN_TRANSACTIONS : "rewarded by"
    ITEMS |o--o{ COIN_TRANSACTIONS : "paid for"

    SESSIONS {
        uuid id PK
        uuid user_id FK
        timestamptz started_at
        timestamptz ended_at "null = active"
        bool is_manual
    }
    SESSION_PAUSES {
        uuid id PK
        uuid session_id FK
        timestamptz started_at
        timestamptz ended_at "null = paused now"
    }
    SESSION_DETAILS {
        uuid session_id PK
        text mode
        uuid course_id FK
        uuid task_id FK
    }
    ROOMS {
        uuid id PK
        text name
        int member_limit
        uuid creator_id FK
        text invite_token
    }
    ROOM_MEMBERSHIPS {
        uuid id PK
        uuid room_id FK
        uuid user_id FK
        text role
        timestamptz joined_at
        timestamptz left_at "null = current"
    }
    COIN_TRANSACTIONS {
        bigint id PK
        uuid user_id FK
        text kind
        int amount
    }
```

Only the main columns are shown in the diagram; §1 has the full lists.

---

## 3. Constraints

"Function" means the rule is checked inside a database function (§5) because a plain
constraint cannot express it.

### Sessions and timer

| Rule | How | Protects |
| --- | --- | --- |
| One active session per user | Partial unique index on `sessions(user_id)` where `ended_at IS NULL` | ADR-0003 |
| A user's sessions never overlap | Exclusion constraint `USING gist`: `user_id` with `=`, range `tstzrange(started_at, ended_at)` with `&&` (needs `btree_gist`) | ADR-0011, ADR-0016 |
| Active session counts as open-ended | A `NULL` upper bound makes the range unbounded (PostgreSQL range types; TECH_RESEARCH §5) | ADR-0011 |
| Touching sessions are allowed | The two-argument range constructor is half-open `[)`, so `end = next start` does not overlap | ADR-0011 |
| A session ends after it starts | `CHECK (ended_at IS NULL OR ended_at > started_at)` | data integrity |
| One open pause per session | Partial unique index on `session_pauses(session_id)` where `ended_at IS NULL` | ADR-0003 |
| Pauses of a session never overlap | Exclusion constraint: `session_id` with `=`, pause range with `&&` | elapsed time is correct (ADR-0003) |
| A pause ends after it starts | `CHECK (ended_at IS NULL OR ended_at > started_at)` | data integrity |
| Pauses lie inside their session | Function (start/pause/edit functions) | elapsed time is correct |
| A pause and a session's details belong to the session's user | Composite FK `(session_id, user_id)` → `sessions(id, user_id)`, on delete cascade (task 024) | ADR-0016 |
| A session's course and task are its owner's | Composite FKs `(course_id, user_id)` → `courses(id, user_id)` and `(task_id, user_id)` → `tasks(id, user_id)`, on delete set null (the link only) (task 024) | #49, ADR-0006 |
| Only finished sessions can be edited | Function `edit_session` | ADR-0007 |
| Edited or manual times are not in the future | Function: `ended_at` ≤ `now()` (#57) | data integrity |
| A session's task belongs to its course | Trigger on `session_details` (`private.check_session_task_course`, task 042-v3): with a task, `course_id` must equal the task's current `course_id` (both null for a task without a course); otherwise `task_course_mismatch`. Checked on insert, and on update only when `course_id` or `task_id` changes, so a row whose task was moved to another course later is kept and not locked by other updates. Foreign-key actions (a deleted course or task clears the link) are not checked; another user's course or task is left to the composite foreign keys (23503). Same rule as the timer's pickers (UI_UX.md §3.3) | #49, statistics per course |

An overlapping insert or edit fails with SQLSTATE `23P01`; the UI maps it to a translated
message (ADR-0011, ADR-0016). The edit functions turn it into the code `session_overlap`
(P0001, task 042-v2; §5.2).

### Rooms

| Rule | How | Protects |
| --- | --- | --- |
| Invite token is unique | Unique constraint on `rooms.invite_token` | ADR-0014 |
| Member limit is 1–20 | `CHECK (member_limit between 1 and 20)` | ADR-0012, ADR-0038 |
| A room never has more members than its limit, also when the limit changes | `set_member_limit` refuses a value below the current member count (`member_limit_below_count`) | ADR-0038 |
| A user has at most 10 open memberships | `create_room`, `join_room` (`room_limit_reached`), under a per-user lock | ADR-0038 |
| A user has at most one open membership per room | Partial unique index on `room_memberships(room_id, user_id)` where `left_at IS NULL`. The exclusion constraint below refuses a second open row first (`23P01`: two open intervals overlap); the index also serves lookups (task 048) | ADR-0014 |
| A user's membership intervals in one room never overlap | Exclusion constraint: `room_id` and `user_id` with `=`, `tstzrange(joined_at, left_at)` with `&&` | ADR-0005 (clipping never double counts) |
| `role` is `owner` or `member` | `CHECK` | ADR-0014 |
| A membership never ends before it starts | `CHECK (left_at is null or left_at >= joined_at)` | ADR-0005 (task 048-v2, Q2) |
| Room name 1–50 and message body 1–500 characters after trimming; a message's time is the server's | `CHECK`s + triggers `rooms_before_write`, `room_messages_before_insert` | #53, K11, R7 |
| Room never exceeds its limit | Function `join_room`, with the room row locked (`FOR UPDATE`) so two joins at once cannot both pass | ADR-0012 |
| Exactly one creator-role holder, always a current owner | `rooms.creator_id NOT NULL` (one column, so at most one holder); that the holder is an open owner is checked **at commit** by the deferred constraint triggers `rooms_creator_is_owner` and `room_memberships_creator_is_owner` (`private.check_room_creator`, error `room_creator_not_owner`; a room deleted in the same transaction is skipped, so its cascade passes; task 048-v2, Q1), and by every role function | ADR-0014 |
| The creator-role holder cannot be removed or demoted | Functions `remove_member`, `set_owner_role` | ADR-0014 |
| A room with no members does not exist | Function `leave_room` / `delete_account` deletes the room when the last member leaves | ADR-0014 |

### Rewards and shop

| Rule | How | Protects |
| --- | --- | --- |
| A cat is granted at most once | PK `user_cats(user_id, cat_key)` | ADR-0020 |
| An item is bought at most once | PK `user_items(user_id, item_key)`, and a partial unique index on `coin_transactions(user_id, item_key)` where `kind = 'purchase'` | ADR-0021 |
| An achievement is granted at most once | PK `user_achievements(user_id, achievement_key)`, and a partial unique index on `coin_transactions(user_id, achievement_key)` where `kind = 'achievement'` | ADR-0008, ADR-0021 |
| A session is rewarded at most once | Partial unique index on `coin_transactions(session_id)` where `kind = 'session_reward'` | ADR-0008 (two tabs ending the same session) |
| Each ledger kind has its matching reference | `CHECK` per `kind` (e.g. `purchase` ⇒ `item_key IS NOT NULL` and `amount < 0`) | ADR-0008 |
| No zero entries | `CHECK (amount <> 0)` | ledger stays readable |
| A session's ledger entries sum to `floor(minutes ÷ 2)` | Functions `end_session`, `edit_session`, `add_manual_session`; tested in pgTAP | ADR-0021 |
| No purchase while the balance is negative or below the price | Function `buy_item`, with a per-user lock so two purchases cannot both pass | ADR-0021 |
| One item per slot per cat | PK `cat_equipment(user_id, cat_key, slot)` | ADR-0021 |
| A worn item is owned, and worn in its own slot | FK `(user_id, item_key)` → `user_items`; FK `(item_key, slot)` → `items(key, slot)` | ADR-0021 |
| A cat wearing items is unlocked | FK `(user_id, cat_key)` → `user_cats` | ADR-0020 |
| Achievement coins are between 20 and 75 | `CHECK (coins BETWEEN 20 AND 75)` on `achievements` | ADR-0021 |
| Item slot and tier values | `CHECK` on `items.slot`, `items.tier` | ADR-0021 |
| Placement type matches the slot | `CHECK`: `neck` type ⇔ `neck` slot; `hood`, `hat`, `bow` ⇒ `head` slot | ADR-0028 |
| Hood opening only for hoods | `CHECK`: `placement_type = 'hood'` ⇒ `opening_center_x`, `opening_center_y`, `opening_width` all `NOT NULL`; otherwise all three `NULL` | ADR-0028 |
| Placement values are positive | `CHECK`: `eye_distance > 0`, `width_factor > 0`, `opening_width > 0` when set | ADR-0028 |

### Settings

| Rule | How | Protects |
| --- | --- | --- |
| Goals are in range when set | `CHECK (daily_goal_minutes IS NULL OR daily_goal_minutes BETWEEN 1 AND 1440)` (a day) and `CHECK (weekly_goal_minutes IS NULL OR weekly_goal_minutes BETWEEN 1 AND 10080)` (a week), same constraint names as P1-04's `> 0` checks, replaced by migration `goal_bounds` (P2-03, task 036; task 033-v2, K4). Zod repeats the bounds (`DAILY_GOAL_MAX`, `WEEKLY_GOAL_MAX`). pgTAP: `goals_test.sql` | ADR-0025 |
| Language is supported | `CHECK (language IN ('tr', 'en'))` | ADR-0010 |
| Text lengths | `CHECK` on character length: display name 1–30, room name 1–50, chat message 1–500 (task 046-v2); course name 1–50, task title 1–200 (task 022; trimmed by a trigger) | #53 |
| Course names unique per user | Unique index on `courses(user_id, lower(name))`, archived courses included. Known limitation: `lower()` is not Turkish-aware (`İ`, OPEN_QUESTIONS #84) | task 022 |
| A task's course is the user's own | Composite FK `tasks(course_id, user_id)` → `courses(id, user_id)` (an FK ignores RLS, so `course_id` alone would accept another user's course) | #49, ADR-0006 |
| Timezone is a valid IANA name | Trigger checking `pg_timezone_names` (a `CHECK` cannot look up time zones) | ADR-0010, ADR-0022 |
| Username format | Trigger trims and lower-cases; `CHECK (username ~ '^[a-z0-9_.]{3,20}$' and username !~ '(^\.\|\.$\|\.\.)')` (no dot at the start or end, no two dots in a row) | ADR-0033 |
| Username unique, case-insensitive | `UNIQUE (username)` on the lower-cased value | ADR-0033 |
| Username not reserved | Trigger checking `private.reserved_usernames` | ADR-0033 |

---

## 4. Access table (RLS)

Who can do what with **direct table access** through the Supabase API. Everything that is
"nobody" here may still be changed by a database function (§5), which checks its own rules.

- **self** — the user the row belongs to.
- **roommate** — a user who is **currently** a member of a room together with the row's
  user (ADR-0014 visibility rule).
- **room member** — a current member of the row's room.
- **owner** — a current owner of the row's room.
- **signed-in** — any authenticated user.
- **nobody** — no direct access; only through the function named.

| Table | Read | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `profiles` | self, roommate | nobody (created at sign-up) | self (`username`, `display_name`) | nobody (`delete_account`) |
| `user_settings` | self | nobody (created at sign-up) | self | nobody (`delete_account`) |
| `sessions` | self; roommate ¹ | nobody (`start_session`, `add_manual_session`) | nobody (`end_session`, `edit_session`) | nobody (`delete_session`) |
| `session_pauses` | self; roommate ¹ | nobody (`pause_session`) | nobody (`resume_session`, `edit_session`) | nobody (`edit_session`, `delete_session`) |
| `session_details` | self | nobody (`start_session`, `add_manual_session`) | self (`course_id`, `task_id`) ² | nobody |
| `heartbeats` | self | nobody (`heartbeat`) | nobody (`heartbeat`) | nobody |
| `courses` ² | self | self | self | self |
| `tasks` ² | self | self | self | self |
| `rooms` | room member | nobody (`create_room`) | nobody (`rename_room`, `set_member_limit`, `regenerate_invite_link`, `transfer_creator_role`) | nobody (`delete_room`) |
| `room_memberships` | room member ³ (open rows, and closed rows for 1 minute after `left_at`: ADR-0041, task 058); self (own rows, task 046-v2 K6) | nobody (`create_room`, `join_room`) | nobody (role and leave functions) | nobody |
| `room_messages` | room member, whole history (#54) | room member, as self | nobody (#54) | nobody (#54) |
| `cats`, `items`, `achievements` | signed-in | nobody (migrations) | nobody (migrations) | nobody (migrations) |
| `user_cats` | self | nobody (reward functions) | nobody | nobody |
| `user_items` | self | nobody (`buy_item`) | nobody | nobody |
| `user_achievements` | self | nobody (reward functions) | nobody | nobody |
| `cat_equipment` | self | self | self | self |
| `coin_transactions` | self | nobody (reward and shop functions) | nobody | nobody |
| `realtime.messages` (Presence) | room member, for the room's private channel (ADR-0017) | room member (track own presence) | — | — |

1. **Since task 047 (ADR-0039, K17):** a roommate can read only the **active** session
   (`ended_at is null`) of a user who is **currently** a member of a room where the reader
   is currently a member, and the pauses of that session. Finished sessions of others are
   never readable; room statistics come from a SQL function as minutes (ADR-0039). Former
   members' sessions are not readable at all. (Before task 047 the design let roommates
   read every session overlapping a shared membership interval.)
2. Courses and tasks are owner-only (#49).
3. **Since task 048 (Q3):** only the **open** rows of the reader's rooms; former members'
   rows are not readable by other members (statistics come from SQL, ADR-0039).
   A user also reads their **own** rows, also after leaving or being removed, so the
   Realtime update that closes their membership reaches them (task 046-v2, K6).

All gamification data (cats, equipped items, coins) is visible **only to its owner** in the
first version (#55).

---

## 5. Database functions

All functions run with the caller's identity (`auth.uid()`) and check it themselves. They
are `security definer` where they must write tables that the caller cannot write directly
(§4), with a fixed `search_path` (details in `SECURITY.md`). Errors are raised with codes
that the UI maps to i18n keys (ADR-0010).

### 5.1 Timer

| Function | Input | What it does | Checks |
| --- | --- | --- | --- |
| `start_session` | `mode`, `course_id?`, `task_id?` | Inserts a session with `started_at = now()` and its `session_details` row | No active session (unique index); no overlap (exclusion constraint); course/task belong to the caller |
| `pause_session` | `at?` (Pomodoro only) | Inserts a pause for the caller's active session, with `started_at = now()`, or, for a Pomodoro break, at the exact end of the 25-minute work phase (UI_UX.md #68) | An active session exists; it is not already paused; `at`, if given, is a work-phase end computed from the session's own data and not later than `now()` |
| `resume_session` | — | Sets `ended_at = now()` on the open pause | An open pause exists |
| `heartbeat` | — | Upserts `heartbeats.last_seen_at = now()` | — |
| `server_time` | — | Returns `clock_timestamp()`: the client measures its clock offset with it (task 027, P1-12) | None (returns no data); security invoker, `authenticated` only |
| `end_session` | `ended_at?` (optional: the "end at last heartbeat" suggestion, ADR-0007) | See below | An active session exists; `ended_at`, if given, lies between `started_at` and `now()` |

**Built in task 027 (P1-12)** — `server_time` (migration `…_server_time.sql`). The
browser's clock can be off, while `started_at` and the pauses are server times. The client
calls `server_time()` three times, notes the local send and receive times and keeps the
sample with the shortest round trip, the server time taken as the middle of it
(`domain/timer/clock.ts`); measured again every 10 minutes and when the window gets focus.
The HTTP `Date` header was not used: it has whole seconds only and is not readable by the
browser on a cross-origin response unless the API exposes it. `clock_timestamp()` rather
than `now()`, because `now()` is the start of the transaction.

**Built in task 025 (P1-10)** — `start_session`, `pause_session`, `resume_session`,
`end_session` (migration `…_timer_functions.sql`). Details of the implementation:

- **Errors** (decided by the user, task 025-v2): SQLSTATE `P0001` with a fixed code as
  the message; the UI maps the code to an i18n key. Later API functions follow the same
  rule. Codes: `not_signed_in`, `invalid_mode`, `course_not_found`, `task_not_found`
  (a missing and another user's course/task give the same code, SECURITY.md F7),
  `session_already_active`, `no_active_session`, `already_paused`, `not_paused`,
  `pause_time_required`, `pause_time_not_allowed`, `invalid_pause_time`,
  `invalid_end_time`. Since P2-06 (task 042-v3) `start_session` can also give
  `task_course_mismatch` (the trigger of §3: a task of another course); the UI translates it since
  P2-07 (task 044).
- **Error helper (P2-08, task 039):** every API error is raised by
  **`private.raise_api_error(p_code text)`** (`raise exception using errcode = 'P0001',
  message = p_code`). It is not security definer, has `search_path = ''` and cannot be
  executed by `PUBLIC`, `anon` or `authenticated`.
  - **Before:** the helper was `private.raise_timer_error` (task 025). It was renamed
    because P2-01 and P2-04 used it for date-range errors too.
  - **Migration `…_general_error_helper.sql`:** creates the new helper, replaces its
    eight callers with `create or replace`, then drops the old one. The callers are
    `private.require_user`, `private.lock_active_session`, the four timer functions,
    `get_daily_minutes` and `get_course_minutes`. Their bodies are the same apart from the
    name; security definer, `search_path` and grants are unchanged.
  - **Tests:** `supabase/tests/api_error_test.sql`.
  - **Rule:** new functions (P2-06 onwards) call `private.raise_api_error`.
- **Pause by mode** (decided by the user, task 025-v2: **no manual pause in Pomodoro**;
  UI_UX.md §3.3 shows Pause/Resume only in free mode): free mode pauses from `now()` and refuses `at`; Pomodoro pauses only for
  the automatic break and needs `at`. The work phase starts at the last resume ("Continue")
  or the session start; `at` must be within **1 second** of that start + 25 minutes (a
  browser keeps milliseconds, the database microseconds) and not later than `now()`. The
  stored time is the server's value.
- **Ending earlier than now** (`ended_at`): pauses starting at or after the end are
  removed; a pause running at the end is closed there.
- The caller's active session is locked (`for update`) by pause, resume and end, so two
  tabs cannot change it at once. A second `end_session` finds no active session
  (`no_active_session`).
- **No rewards yet:** steps 2–5 below come with the coin ledger and the reward check
  (Phase 4).

**`end_session` steps** (one transaction):

1. Close the open pause, if any, at the end time; set `sessions.ended_at`.
2. Compute the session's study minutes: whole minutes of (`ended_at − started_at −
   pauses`) (ADR-0021).
3. Insert a `session_reward` ledger entry of `floor(minutes ÷ 2)` if it is not zero. The
   unique index on `session_reward` makes a second call (two tabs) a no-op.
4. Run the **reward check** (§5.3) for the caller.
5. Run the "Better together" part of the reward check for every user who is currently a
   roommate of the caller, because their shared time may have grown too.

### 5.2 Session edits and manual sessions (ADR-0007, ADR-0021)

| Function | Input | What it does | Checks |
| --- | --- | --- | --- |
| `edit_session` | `session_id`, `started_at`, `ended_at` | Updates the times; clips pauses to the new range and removes pauses entirely outside it (#51); recomputes coins and writes a `session_correction` for the difference (if not zero); runs the reward check for the caller and the "Better together" check for roommates | The session belongs to the caller and is finished; `started_at < ended_at`; `ended_at` not later than `now()` (#57); no overlap (exclusion constraint) |
| `add_manual_session` | `started_at`, `ended_at`, `mode`, `course_id?`, `task_id?` | Inserts a session with `is_manual = true` and its details; writes a `session_reward` of `floor(minutes ÷ 2)`; runs the reward checks | Same as `edit_session` |
| `delete_session` | `session_id` | Writes a `session_correction` that brings the session's ledger sum to 0 (if not already 0); deletes the session (pauses and details by cascade). Grants already given stay (ADR-0020, ADR-0021) | The session belongs to the caller and is finished (#52) |

Achievement coins are never taken back (ADR-0021); edits only write session corrections.

**Phase 2 (P2-06), decided in task 033-v2:** the functions are built **without coins**
(ledger steps come in P4-04). The UI does not ask for a mode when adding a session by hand
and sends **`free`** (K7; `is_manual = true` marks the session). A finished session's
course and task are changed by a direct update of `session_details` (`course_id`,
`task_id`, allowed for the owner in §4), not by `edit_session` (K8). Errors follow the
P1-10 rule (SQLSTATE `P0001` with a fixed code).

**Built in task 042 (P2-06)** — migration `…_session_edits.sql`, tests
`supabase/tests/session_edits_test.sql`. Changes to the table above, decided by the user:

- **Overlap gives a code** (task 042-v2): the `23P01` of `sessions_no_overlap` is caught and
  raised as `session_overlap` (P0001). Other `23P01` errors are raised unchanged. This
  replaces "overlap stays `23P01`" of task 033-v2.
- **`add_manual_session` has no `mode` input** (task 042-v2): it always writes `free`.
- **No coins yet:** the ledger and reward steps of the table come with P4-04.

| Function | Input → output | Notes |
| --- | --- | --- |
| `edit_session` | `p_session_id uuid, p_started_at timestamptz, p_ended_at timestamptz` → `sessions` row | Locks the session (`for update`). Pauses entirely outside `[start, end)` are removed (a pause ending exactly at the new start or starting exactly at the new end too); the others are clipped to the range. `is_manual` is kept |
| `add_manual_session` | `p_started_at, p_ended_at, p_course_id uuid = null, p_task_id uuid = null` → `sessions` row | `is_manual = true`; details with `mode = 'free'`. Course and task are checked like `start_session` |
| `delete_session` | `p_session_id uuid` → `void` | Pauses and details go by cascade |

- **Security:** all three are `security definer`, `search_path = ''`, `EXECUTE` for
  `authenticated` only. Helpers `private.lock_finished_session`,
  `private.check_session_times` and the trigger function `private.check_session_task_course`
  cannot be executed by `PUBLIC`, `anon` or `authenticated`. The trigger function is
  `security definer` because a direct update (K8) runs it as the caller.
- **Active session:** never edited or deleted by these functions (`session_active`). Its
  times are server times that the live timer reads (ADR-0003), and ending it goes only
  through `end_session`, where rewards will be granted (Phase 4). The user stops it first.
  A manual or edited session that reaches past the active session's start overlaps it.
- **Order of checks and codes:** `not_signed_in` → `session_not_found` (a missing session
  and another user's, SECURITY.md F7) → `session_active` → `invalid_session_time` (a time
  missing, or start ≥ end) → `session_in_future` (end > `now()`; exactly `now()` is
  allowed) → `session_overlap` (touching sessions are allowed). `add_manual_session` checks
  `course_not_found` and `task_not_found` first, and the trigger of §3 gives
  `task_course_mismatch`.

**Built in task 044 (P2-07, the session history)** — migration `…_session_history.sql`,
tests `supabase/tests/session_history_test.sql`. Decided by the user in task 044-v2:

- **K8, read as one save** (task 044-v2): the history form saves the times and the
  course/task **together** through `edit_session_local`, in one transaction; if any check
  fails, nothing changes. The direct update of `session_details` (§4) stays allowed, but
  the UI does not use it for the history form.
- **Local times are turned into instants in SQL** (ADR-0036): the form sends wall-clock
  times of the saved timezone (K9); the `*_local` wrappers convert them and call the
  functions of the table above.

| Function | Input → output | Notes |
| --- | --- | --- |
| `get_sessions` | `p_from date, p_to date, p_before timestamptz = null, p_limit integer = 20` → rows `id, started_at, ended_at, start_local, end_local, study_seconds, is_manual, mode, course_id, task_id` | The caller's **finished** sessions that intersect `[p_from 00:00, p_to + 1 00:00)` in the saved timezone, newest first. Pages by keyset: `started_at < p_before`. `start_local`/`end_local` are wall-clock times in the saved timezone; `study_seconds` = duration − finished pauses. Codes: `invalid_date_range` (a date missing or `p_from > p_to`), `date_range_too_long` (more than 366 days), `invalid_limit` (outside 1–100) |
| `add_manual_session_local` | `p_start_local timestamp, p_end_local timestamp, p_course_id uuid = null, p_task_id uuid = null` → `sessions` row | Converts the times, then `add_manual_session` |
| `edit_session_local` | `p_session_id uuid, p_start_local timestamp, p_end_local timestamp, p_course_id uuid = null, p_task_id uuid = null` → `sessions` row | Order: lock the session (`session_not_found`, `session_active`) → `course_not_found` / `task_not_found` → convert the times → `edit_session` → set course and task (the trigger of §3 gives `task_course_mismatch`). `null` course/task clears the link |

- **Daylight saving** (task 044-v2), in `private.local_range` using
  `private.local_instants` (all offsets of the zone around the guess, kept only if they
  give back the same wall-clock time):
  - A local time that does not exist (clocks go forward) → **`invalid_local_time`**.
    PostgreSQL would move it silently; this does not.
  - A local time that exists twice (clocks go back): the start takes the **first**
    occurrence. The end takes the first too; if that is not after the start but the
    second is, the end takes the **second** (e.g. Berlin 02:50 → 02:20 on the day the
    clocks go back is a 30-minute session).
- **Security:** the three wrappers are `security definer`, `search_path = ''`, `EXECUTE`
  for `authenticated` only. `private.local_instants` and `private.local_range` cannot be
  executed by `PUBLIC`, `anon` or `authenticated`.
- **Not needed for "finished only":** an active session has `ended_at = null`, so the range
  test `ended_at > from` already excludes it; `ended_at is not null` is kept for reading
  (the mutation check of task 044 shows it as an equivalent change).

### 5.7 Daily minutes and streak (ADR-0022, ADR-0036; P2-01)

Decided in tasks 033-v2 and 034-v2; **built in task 034 (P2-01)**, migration
`…_daily_minutes_and_streak.sql`, tests `supabase/tests/daily_minutes_and_streak_test.sql`.

- **Finished sessions only** (K3). Within a day, seconds are summed and then rounded down
  (K2): two sessions of 12 min 54 s on one day give `floor(1548 ÷ 60)` = 25 minutes, so the
  day counts.
- Day boundaries are midnights in the user's `user_settings.timezone`, computed by
  PostgreSQL (`date::timestamp at time zone tz`), so a daylight-saving day has 23 or 25
  hours.

**Core functions** (schema `private`; `EXECUTE` revoked from `PUBLIC`, `anon` and
`authenticated`, tested; the reward check and roommate checks of Phase 4 call them with
other users' ids):

| Function | Input | Output | What it does |
| --- | --- | --- | --- |
| `private.daily_study_seconds` | `p_user_id`, `p_from date`, `p_to date` | `(day, study_seconds, minutes)`, one row per day of the range (0 when nothing) | For each day: the finished sessions' part inside the day minus their pauses' part inside the day; seconds rounded down; `minutes = study_seconds ÷ 60` rounded down |
| `private.streak` | `p_user_id`, `p_today date` | `(current_streak, longest_streak)` | Walks the days from the first study day to `p_today` (rules below). `p_today` is a parameter so tests can choose "today" |

**Streak walk** (ADR-0022, GAMIFICATION.md §4): a day with ≥ 25 minutes adds 1. `p_today`
below 25 minutes changes nothing (today is not missed until it ends). Another day below
25 minutes, **while the streak is above 0**: the first such day of its Monday–Sunday week
is forgiven (keeps the streak), a second one breaks it (0). **While the streak is 0**, a
missed day changes nothing and does not use the week's forgiveness (task 034-v2). The
longest streak is the highest value seen.

**API wrappers** (schema `public`; `security definer`, `search_path = ''`; `EXECUTE` for
`authenticated` only; the caller is always `auth.uid()`, there is no user argument; errors
`P0001` with the codes below):

| Function | Input | Output | Errors |
| --- | --- | --- | --- |
| `get_daily_minutes` | `p_from date`, `p_to date` | `(day, study_seconds, minutes)` for the caller | `not_signed_in`; `invalid_date_range` (a date missing, or `p_from > p_to`); `date_range_too_long` (more than **366 days**, task 034-v2) |
| `get_streak` | — | `(current_streak, longest_streak)` for the caller, today in their timezone | `not_signed_in` |
| `get_today` | — | `(day, day_started_at, day_ends_at, study_seconds, timezone)`: today in the caller's timezone, its start and end instants and the finished study seconds so far | `not_signed_in` |

The client adds the running session's part since `max(started_at, day_started_at)` minus
its pauses, using the clock corrected by `server_time()` (ADR-0036), and fetches again at
`day_ends_at`.

### 5.8 Room statistics (ADR-0005, ADR-0039; P3-05)

Planned in task 054, decisions S1–S7 in 054-v2. **Built in task 054.** Migration
`…_room_stats.sql`; tests `supabase/tests/room_stats_test.sql` and the generated
`room_shared_time_cases_test.sql`.

- **Finished sessions only** (K9). The live part is added in `src/domain/rooms/roomStats.ts`
  (§7).
- **What counts as study:** each session minus its pauses, intersected with the member's
  membership intervals in the room and with the range. It is split at midnights in the
  **viewer's** timezone (K8; `date::timestamp at time zone tz`, so a daylight-saving day has
  23 or 25 hours).
- **Rounding (K2):** seconds are summed within a day, then rounded down.
- **Shared time:** wall-clock time with **at least two** people studying. Three people
  together count once, a pause is not study, and touching ends do not overlap.
- **Former members:** their study while they were members counts, in the totals and in the
  shared time (ADR-0005).
- **A user who left and rejoined** is a current member, so all their intervals count under
  their name (S4).
- **Seeing time from before one joined:** a current member sees the room's time **also from
  before they joined**. This is deliberate (task 054-v2), consistent with the chat history
  (task 048-v2). Only minutes are shown, no intervals (K7).
- **Deleted accounts:** their sessions are deleted with the account, so past room totals
  shrink (ADR-0026; S7).

**Core functions** (schema `private`; not executable by `authenticated` or `anon`, tested).
Shared with the "Better together" check of Phase 4, which intersects one user's ranges with
the others':

| Function | Input | Output | What it does |
| --- | --- | --- | --- |
| `private.room_study_ranges` | `p_room_id`, `p_from timestamptz`, `p_to timestamptz` | `(user_id, ranges tstzmultirange)` | Per user, their finished study in the room inside `[p_from, p_to)`, as described above. Users with nothing are left out |
| `private.shared_ranges` | `tstzmultirange[]` (one per user) | `tstzmultirange` | The union of the pairwise intersections, so at least two users (S6 (a)). Empty input gives `{}`. Checked against the shared cases (ADR-0029) |
| `private.multirange_seconds` | `tstzmultirange` | `numeric` | Seconds covered |

**API** (`security definer`, `search_path = ''`; `EXECUTE` for `authenticated` only):

| Function | Input | Output | Errors, in order |
| --- | --- | --- | --- |
| `get_room_stats` | `p_room_id`, `p_from date`, `p_to date` (days in the caller's timezone) | `(day, kind, user_id, study_seconds, minutes)`, one row per day and `kind`: `member` (a **current** member, `user_id`), `former` (all former members together, `user_id` null), `shared`. Rows with 0 seconds are left out (S1 (a)). No interval or timestamp is returned (K7) | `not_signed_in`; `invalid_date_range`; `date_range_too_long` (more than **42 days**, a 6-week calendar grid, S2); `not_room_member` (also a former member, and a room that does not exist) |

The room total is the sum of the `member` and `former` rows. The client sums daily minutes
over the range, as in personal statistics.

### 5.3 Reward check (ADR-0020, ADR-0021, ADR-0022, ADR-0024)

An internal function, called by the timer, edit and room functions. It reads the catalog
tables, so no threshold is written in the function itself (ADR-0024). For each catalog
entry the user does not hold yet:

| Grant | Condition (from the catalog) | Grant |
| --- | --- | --- |
| Cat, `total_minutes` | Sum of study minutes of all finished sessions ≥ `threshold` | `user_cats` row |
| Cat, `longest_streak_days` | Longest streak (§7) ≥ `threshold` | `user_cats` row |
| Achievement, `session_minutes` | Any finished session has ≥ `threshold` study minutes | `user_achievements` row + `achievement` ledger entry of `coins` |
| Achievement, `rooms_joined` | Number of rooms ever joined or created ≥ `threshold` | same |
| Achievement, `room_shared_minutes` | In some room, shared time with at least one other member ≥ `threshold` (§7) | same |
| Achievement, `week_minutes` | Some calendar week (ADR-0022) has ≥ `threshold` study minutes | same |

Inserts use "do nothing on conflict", so a repeated check never grants twice. Grants are
never removed (ADR-0020, ADR-0021). The starter cat (`karamel`) is granted at sign-up, together with
`profiles` and `user_settings`.

### 5.4 Shop and cats

| Function | Input | What it does | Checks |
| --- | --- | --- | --- |
| `buy_item` | `item_key` | Inserts `user_items` and a `purchase` ledger entry of `−price` | Takes a per-user lock; balance ≥ 0 and ≥ price (ADR-0021); not already owned (PK) |

Equipping is a direct write to `cat_equipment` (§4); the foreign keys check ownership and
the slot.

### 5.6 Users (ADR-0033)

| Function | Input | What it does | Checks |
| --- | --- | --- | --- |
| `is_username_available` | `username` | Returns `true` if the name is valid, not reserved and not taken; nothing else. The **only function `anon` can execute** (sign-up form) | Normalizes like the table (trim, lower case) |
| Trigger `on_auth_user_created` (`private.handle_new_user`) | `auth.users` row; metadata `username`, `timezone`, `language` | Inserts `profiles` (display name = username) and `user_settings` | Invalid, reserved or taken username raises, so the sign-up fails; invalid timezone or language falls back to `UTC` / `tr` |

### 5.5 Rooms and roles (ADR-0012, ADR-0041 superseding ADR-0014, ADR-0023, ADR-0026)

| Function | Input | What it does | Checks |
| --- | --- | --- | --- |
| `create_room` | `p_name`, `p_member_limit` → room id | Under the **user lock**: inserts the room with a new token (`private.new_invite_token`: 32 random bytes, base64url, 43 characters), `creator_id = caller`, and the caller's membership as `owner`. The `rooms_joined` check comes **in Phase 4** (K10) | `not_signed_in`; `invalid_room_name` (1–50 after trimming); `invalid_member_limit` (1–20, ADR-0038); `room_limit_reached` (10 open memberships; closed ones not counted) |
| `get_invite_room_name` | `p_token` → `(name, room_id)` | The room's **name** for a valid token (visibility row R1); `room_id` only when the caller is already a current member, so the invite page can go to the room (task 050, P2); `null` for anyone else. No limit, count or member data | `not_signed_in`; `invite_invalid` for a malformed, unknown, regenerated or deleted room's token — one code, one code path (F7, task 050-v2) |
| `join_room` | `p_token` → room id | A malformed token is refused first; then the **user lock**, then the room **locked by its token** (a regeneration or deletion that commits meanwhile makes the re-checked row not match → `invite_invalid`). Already a current member → the room id, no error, no new row (task 050, P3). Otherwise inserts a `member` row. `rooms_joined` **from Phase 4** (K10) | In order: `not_signed_in`; `invite_invalid`; `room_full` (open members ≥ `member_limit`, ADR-0012); `room_limit_reached` (task 050, P6: the room's limit first). A wrong token never reaches the limit checks. Rejoin after removal: #48 (deferred) |
| `regenerate_invite_link` | `p_room_id` → new token | Under the **room lock**, replaces `invite_token` in one update; the old token is stored nowhere and stops matching at once (U3) | `not_signed_in`; `not_room_member` (also for a room that does not exist); `not_room_owner` |
| `rename_room` | `p_room_id`, `p_name` → the stored name | The name is trimmed and checked first (the rule of `create_room`), then under the **room lock** it is stored (ADR-0041, task 058; migration `room_settings`). `rooms` is not in the Realtime publication: other members see the new name on their next refetch | `not_signed_in`; `invalid_room_name` (null, 1–50 after trimming); `not_room_member` (also for a room that does not exist); `not_room_owner` |
| `set_member_limit` | `p_room_id`, `p_member_limit` → the new limit | The value is checked first, then under the **room lock** the limit is compared with the open member count (a join cannot slip in: `join_room` locks the same row); equal is allowed (task 052, Q6) | `not_signed_in`; `invalid_member_limit` (null, outside 1–20); `not_room_member`; `not_room_owner`; `member_limit_below_count` (ADR-0038, K2) |
| `set_owner_role` | `p_room_id`, `p_user_id`, `p_is_owner` → the target's role | Under the **room lock**, makes a member an owner or takes the role away; the same role again is no error and writes nothing (task 052, Q3) | `not_signed_in`; `invalid_role` (null, before the lock); `not_room_member`; `not_room_owner`; `target_is_self` (Q2: `step_down` exists); `member_not_found`; `creator_protected` (demoting the creator-role holder) |
| `step_down` | `p_room_id` | Under the **room lock**, the caller's role becomes `member` | `not_signed_in`; `not_room_member`; `not_room_owner`; `creator_must_hand_over` (ADR-0014, note 3) |
| `remove_member` | `p_room_id`, `p_user_id` | Under the **room lock**, sets `left_at = now()` on the target's membership and **regenerates the invite link** (task 052-v2, Q1 (a)): the removed user's copy stops working; access ends at commit, since every policy and helper counts only open memberships | `not_signed_in`; `not_room_member`; `not_room_owner`; `target_is_self` (`leave_room` exists); `member_not_found`; `creator_protected`. An owner can remove another owner (ADR-0014) |
| `transfer_creator_role` | `p_room_id`, `p_user_id` | Under the **room lock**: the target becomes an owner, then `creator_id` moves; the caller stays an owner (ADR-0014). The deferred creator check runs at commit, after both statements | `not_signed_in`; `not_room_member`; `not_room_creator`; `target_is_self`; `member_not_found` |
| `leave_room` | `p_room_id`, `p_new_creator_id?` → `'left'` or `'room_deleted'` | Under the **room lock** (`private.leave_room_as`, shared with `delete_account`): the **last member** deletes the room (memberships and messages by cascade) and gets `room_deleted`; the **creator-role holder** with others left names a successor, who becomes an owner and the holder; then `left_at = now()` (task 050, P1, P7) | `not_signed_in`; `not_room_member`; `new_creator_required`; `new_creator_invalid` (the leaver, not a current member, named by someone who does not hold the role, or named by the last member) |
| `delete_room` | `p_room_id` | Under the **room lock**, deletes the room; memberships and messages are removed by cascade, sessions stay (ADR-0003). No notification. The UI asks for a confirmation first (ADR-0041, task 058; ADR-0014 had none); the function itself does not change | `not_signed_in`; `not_room_member` (also for a room that does not exist); `not_room_creator` |
| `delete_account` | — | For each room where the caller holds the creator role: transfers it to the oldest owner, else the oldest member (who becomes an owner); "oldest" = earliest `joined_at` of the current membership. Deletes rooms where the caller is the last member. Then deletes the auth user; all user rows go by cascade (ADR-0026) | — |

**Locks (task 050, P4):** the caller's `profiles` row (`for update`) serializes everything that
adds a membership for that user (the 10-room limit); the `rooms` row (`for update`) serializes
everything about one room (member limit, regeneration, leaving, and the role functions of
P3-03). Always **user before room**, so no two functions wait on each other in a cycle.

**Deferred creator check:** the creator rule of P3-01 runs at commit. `create_room` inserts the
room before its first membership and `leave_room` moves the role in several statements, so
they rely on the default deferred mode; the API cannot change it.

Sessions are never written by room functions (ADR-0003).

---

## 6. Realtime

Two Realtime features are used (ADR-0006, ADR-0017): **Presence** on private channels and
**Postgres Changes** on a few tables. Postgres Changes delivers a row only to subscribers
whose RLS allows reading it (TECH_RESEARCH §6), and every change counts against the free
plan's 2M messages/month.

| Table or channel | Realtime | Why |
| --- | --- | --- |
| Presence channel per room (private) | **Yes** | Online/offline; not stored (ADR-0006, ADR-0017) |
| `sessions` | **Yes** | "Studying for 1 h 12 min" comes from the active session row (ADR-0006) |
| `session_pauses` | **Yes** | Roommates see a pause start and end (needed for correct elapsed time) |
| `room_messages` | **Yes** | Live room chat (ADR-0006) |
| `room_memberships` | **Yes** (#58) | Member list and roles update without reloading |
| `heartbeats` | **No, deliberately** | A write every 60 s per user would flood Realtime (ADR-0016) |
| `session_details` | **No, deliberately** | Private; only the owner needs it and the owner wrote it |
| `profiles`, `user_settings` | No | Changes are rare; reloaded with the query |
| `rooms` | No | Limit and link changes are rare; reloaded |
| Catalog tables | No | Change only by migration |
| `user_cats`, `user_items`, `user_achievements`, `cat_equipment`, `coin_transactions` | No | Only the user's own actions change them; the function result returns the new state |
| `courses`, `tasks` | No | Private; own actions only |

Broadcast is not used (ADR-0006).

**Channels and policies (P3-04, task 053; ADR-0017, ADR-0040).** Every channel is private.

| Topic | Carries | Policy on `realtime.messages` |
| --- | --- | --- |
| `room:<room id>` | Presence (key = own `auth.uid()`); Postgres Changes on `room_messages` and `room_memberships` filtered by `room_id` | Presence select and insert for current members (`private.is_room_topic_member()`, a K15 helper) |
| `user:<own uid>` | Postgres Changes on `sessions`, `session_pauses` and the user's own `room_memberships` rows (removal, K6) | Broadcast select, only where the topic equals `'user:' || auth.uid()` (ADR-0040) |

There is no other policy: nobody can send Broadcast, and nothing else can be inserted.
Client rules, from the experiments of task 053:

- **Publication:** subscribe only to published tables. A subscription to an unpublished
  table makes Realtime answer "Unable to subscribe to changes", and **all** Postgres Changes
  of that channel stop.
- **Refused channels:** a refused channel is removed at once (`removeChannel`). A refusal
  arrived after about 5 s locally.
- **Using events:** an event only triggers a refetch of the affected query (R6). A delete
  event carries only a primary key and reaches every subscriber (SECURITY §2.7), so it is
  used only to match an id the client holds.
- **Removal:** when its own membership row closes, the client removes the room channel and
  refreshes the session (R5 (b)). A new token makes Realtime close channels the user can no
  longer read.
- **End of a session:** the roommate policy on `sessions` covers 1 minute after the end
  (ADR-0039 item 7 note), so the ending update is delivered. The client also refetches when
  the window regains focus.

**The client's `user:<uid>` channel (P3-06, task 055).** One channel for the signed-in app
(`src/data/realtime/useUserChannel.ts`, opened in the app layout). Its bindings on
`room_memberships`: INSERT and UPDATE filtered by `user_id=eq.<uid>`, and DELETE without a
filter (only the primary key is sent), matched against the membership ids of the user's
rooms list. A matching event refetches the rooms queries; a closed membership also refreshes
the session (R5 (b)). After a reconnect the rooms queries are refetched. P3-07 (task 057)
adds INSERT and UPDATE on `sessions` and `session_pauses` without a filter (RLS sends only
the user's own rows and current roommates' running sessions, plus the 1-minute window after
an end). An event from a user who is not the viewer or a member of the viewer's rooms is
ignored; otherwise the live-sessions query is refetched, and the room statistics too when a
session ended. The bindings are listed in `src/data/realtime/bindings.ts`. P3-09 (task 062,
Q6 (a)) adds no channel or binding: Home and the Rooms page read Presence from the same room
channels and **one** query for the running sessions of all the user's roommates
(`.in('user_id', …)`, open sessions only), under the same `LIVE_KEY`, so the same events
refetch it. Cost: one more `sessions` read per roommate session event while Home or the Rooms
page is open; Realtime messages are unchanged.

**Message quota (task 057, ROADMAP note of task 056):** **DELETE is bound only on
`room_memberships`.** `sessions` and `session_pauses` have no DELETE binding: a delete event
is unfiltered (SECURITY §2.7), so it would reach every signed-in user for every deleted
session in the project; a running session is never deleted (it is ended), and a deleted
past session reaches the room statistics on their next refetch. A unit test fixes the list.

**The client's `room:<id>` channels (P3-07, task 057; Q1 (a), Q2).** One private channel per
room of the user, opened for the whole signed-in app (`src/data/realtime/roomChannels.ts`,
started in the app layout; at most 10, ADR-0038). Each carries Presence (key = own uid,
empty payload, T7) and Postgres Changes INSERT on `room_messages` and INSERT/UPDATE on
`room_memberships`, both filtered by `room_id`. A message event fetches the messages since
the latest one held minus 10 s, deduplicated by id (Q4 (a)), or only marks the chat stale
when it is not on screen. A membership event refetches the room, its live sessions and its
statistics, and (S4 updated, task 063) the user's rooms list, so Home and the Rooms page
show other members joining or leaving live: one more read of the rooms list per membership
event, no new binding. A channel refused before its first join is removed at once; a drop after that
shows "Live updates paused", and the reconnect refetches the members and the chat. A room
that leaves the user's rooms list closes its channel.

**Removals and leaves reach the other members (task 058, ADR-0041).** Task 057-v3 accepted
that other members missed the UPDATE that closes a membership, because they could read only
open rows (task 048 Q3). The read policy now keeps a closed row readable by the room's
members for 1 minute after `left_at` (migration `room_settings`), so the room channel's
UPDATE binding delivers it and their pages refetch. SECURITY §2.8 is resolved.

**Sign-out and a change of user (task 056).** When the session ends or belongs to another
user, the client clears the whole query cache (keys do not carry the user) before the new
session is rendered, and removes every Realtime channel (`src/app/auth.tsx`).

---

## 7. Computed values

Nothing below is stored as a counter (ADR-0003, ADR-0005, ADR-0022). The rule from
ADR-0024: values that **affect rewards are calculated only in SQL**; **display-only**
values are calculated in TypeScript (`domain/`). Exceptions that exist in both, with the
same test cases in Vitest and pgTAP: `minutes ÷ 2` for the live coin display and room
shared time. **ADR-0036** (accepted in task 034-v2): every value grouped by the user's day
comes from SQL, charts included; TypeScript only adds the live part of today.

| Value | Where | How |
| --- | --- | --- |
| **Elapsed time** of the active session | TS | Server now − `started_at` − pauses (ADR-0003); the client corrects its clock with the server time (`server_time()`, §5.1); never counts ticks |
| **Study minutes** of a session | SQL (rewards); TS (display) | Whole minutes of (`ended_at − started_at − pauses`) |
| **Coins** of a session | SQL | `floor(minutes ÷ 2)` in `end_session`, `edit_session`, `add_manual_session` |
| **Live coins** of the active session | TS | `floor(minutes ÷ 2)` on the running timer (exception, ADR-0024) |
| **Balance** | SQL | Sum of `coin_transactions.amount` for the user (a function or a `security_invoker` view, ADR-0016) |
| **Total study minutes** (hour cats) | SQL | Sum of study minutes of all finished sessions |
| **Daily minutes** per day | SQL only (streak, achievements, charts, study calendar, goal rings; ADR-0036) | Finished sessions; sessions and pauses split at midnight in the user's timezone (ADR-0022, ADR-0010); the study **seconds** of a day are summed, then rounded down (K2). §5.7 |
| **Today, live** (rings, today's calendar cell) | TS | Today's seconds from SQL + the active session's part since max(`started_at`, today's start from SQL) − pauses, then rounded down (ADR-0036); the live part uses the clock corrected by `server_time()` (task 034-v2). No midnight arithmetic in TS |
| **Streak** (current and longest) | SQL | From daily minutes of finished sessions (K3): a day counts with ≥ 25 min; 1 missed day per calendar week (Monday–Sunday) is forgiven and does not add, only while a streak is running (task 034-v2); today is not missed until it ends (ADR-0022). The UI reads the result (ADR-0024). §5.7. **The 25-minute threshold is repeated for display** in `STREAK_DAY_MINUTES` (`src/domain/stats/streakRing.ts`: the Home ring and its ✓, task 035-v2); the SQL check `v_day.minutes >= 25` in `private.streak` is the one that counts. Change both together; the TS constant points to the SQL (no new migration was made just to add a comment there) |
| **Week minutes** (Star of the week) | SQL | Daily minutes summed over Monday–Sunday in the user's timezone |
| **Item placement** on a cat | TS | Display-only (ADR-0024): position and size from the cat's landmarks and the item's placement columns, by the rules in the [assets README](assets/README.md#automatic-placement) (ADR-0028) |
| **Personal statistics** (day/week/month, charts, per course) | SQL values, drawn in TS | Week and month totals = sums of SQL daily minutes. Per-course totals of a range also need day boundaries, so they come from SQL (joins `session_details`, ADR-0016; ADR-0036). Shape decided in task 037-v2 (D6), **built in task 037-v4** (migration `…_course_minutes.sql`, tests `supabase/tests/course_minutes_test.sql`): `public.get_course_minutes(p_from date, p_to date)` → `(course_id uuid, course_name text, archived boolean, study_seconds bigint, minutes int)`; the caller is `auth.uid()`, `security definer`, `search_path = ''`, `EXECUTE` for `authenticated` only, **no `private` core** (no feature needs another user's courses, ADR-0006). Range from midnight of `p_from` to midnight after `p_to` in the user's timezone, finished sessions only (K3), each session clipped to the range minus its clipped pauses, seconds summed per course then rounded down (K2). Rows only for courses with at least one whole minute (no "0 min" rows), ordered by seconds descending, one `course_id IS NULL` row ("No course") last. Errors as `get_daily_minutes`: `not_signed_in`, `invalid_date_range`, `date_range_too_long` (366 days) |
| **Goal met** | TS | SQL daily minutes (or their weekly sum) ≥ the current goal; past days use the current goal (ADR-0025); no goal set → nothing to evaluate |
| **Member's time in a room** | SQL (finished); TS (live part) | Member's sessions clipped to their membership intervals and the range, split at midnight in the **viewer's** timezone; minutes per day and in total (ADR-0005, ADR-0039, task 046-v2 K7–K9). No intervals are returned. `get_room_stats` (§5.8). **Live part** (`roomTotals`, `src/domain/rooms/roomStats.ts`): each running session from the latest of its start, the member's current `joined_at` and today's start (`get_today`) to the server's now, added to today's seconds, then rounded down (S5 (a)). A row with `ended_at` set is finished, even in the one-minute window (task 053) |
| **Room total time** | SQL (finished); TS (live part) | Sum of all members' and former members' clipped time (former members without identity); never summed across rooms (ADR-0005, ADR-0039) |
| **Room shared time** (display) | SQL (finished); TS (live part: overlaps among active sessions only, task 047 K18) | Time with ≥ 2 members studying, each clipped to their intervals (ADR-0005); the same SQL core as "Better together" (ADR-0039). SQL: `private.shared_ranges` (§5.8). TS: `sharedMs` (`src/domain/rooms/sharedTime.ts`), used for the live part among running sessions. Both are checked against `tests/shared-cases/room-shared-time.json` (ADR-0029; the pgTAP file is generated by `npm run gen:shared-cases`, and CI checks that it is up to date) |
| **Shared time for "Better together"** | SQL | For one user and one room: time when the user and at least one other member were both studying, each clipped to their membership intervals (ADR-0021, ADR-0024) |

Timezone: daily values use the user's **current** timezone from `user_settings`, past days
included; no timezone history is kept, like goals (#56, ADR-0025).

ADR-0005 allows moving room statistics to a SQL function or daily aggregates later, if
history grows.

---

## 8. Design notes and assumptions

- **Verified in task 024 (P1-09):** `tstzrange(started_at, ended_at)` with a `NULL` end
  works directly in the exclusion constraint (`sessions_no_overlap`), and the `NULL` end is
  unbounded: nothing can start after an active session's start (pgTAP). `btree_gist` was
  verified in P1-01/P1-03b.
- **Two active sessions:** both ranges are open-ended, so they always overlap; the
  exclusion constraint (`23P01`) usually fires before the unique index (`23505`). Both stay:
  the unique index also serves the "active session" lookup. The same holds for two open
  pauses. `start_session` (P1-10) checks for an active session first and reports it
  clearly (UI_UX.md §5).
- **Account deletion is left to a later phase** (to be placed in `ROADMAP.md`); the design
  in §5.5 follows ADR-0026. **[not verified]** Whether the `auth.users` row can be deleted
  from a database function, or Supabase's admin API is required: **verify in Phase 1**.
  The hand-over steps of `delete_account` stay in the database either way.
- `mode` (Pomodoro or free) is not time data, so it is kept in `session_details`, not in
  the room-readable `sessions` table (ADR-0016; accepted in task 007-v2).
- "Better together" uses only finished sessions; checking roommates at every
  `end_session` and `edit_session` means both users get it when the second one ends
  (accepted in task 007-v2).
- **Partial overlap visibility:** no longer applies since task 047: roommates read only
  the active session (§4 note 1, ADR-0039). The running session's full `started_at` is
  visible, also if it started before the reader joined (it is the "studying for …" value).
- **Helper functions for RLS:** checks like "is the reader currently in a room with this
  user" are needed by several policies; they are written as small `security definer`
  helper functions to avoid recursive RLS on `room_memberships` (details in
  `SECURITY.md`). They live in the non-exposed schema **`private`**, created in P1-03
  (`supabase/migrations/…_database_base.sql`); `authenticated` has `USAGE` on it, and each
  function needs its own `EXECUTE` grant. **RLS helpers (task 046-v2, K15):** they may be
  executable by `authenticated` because policies call them as the querying role, on three
  conditions: no parameter for the user being checked (the caller is always `auth.uid()`;
  a room id or the other user's id is allowed), they return only a boolean about the
  caller, and the list of such functions is fixed by name in a pgTAP test (SECURITY.md
  §3.1). **Checked in task 048:** a policy that calls a function needs the querying role's
  `EXECUTE`. The helpers are `private.is_room_member(room_id)` and
  `private.shares_room_with(other_user)` (open memberships only), fixed by name in
  `supabase/tests/whole_schema_security_test.sql`.
- **Performance:** streak and reward checks scan the user's sessions on every end or edit.
  This is fine for the expected scale (ADR-0017); indexes on `sessions(user_id,
  started_at)` and on the open rows of `room_memberships` (by room, by user; task 048) exist. Revisit if it becomes slow.
