# 019 — Profiles and settings (P1-04)

Date: 2026-12-01 · Prompt: [`../prompts/019-profiles-and-settings.md`](../prompts/019-profiles-and-settings.md)

## 1. Files

- New: `supabase/migrations/20261201163353_profiles_and_settings.sql`,
  `supabase/tests/profiles_and_settings_test.sql`, `docs/decisions/0033-usernames.md`.
- Changed: `supabase/tests/database_base_test.sql` (the "no function open to `anon`" check
  names its one exception), `CLAUDE.md` (invariant), `docs/CURRENT_STATE.md`,
  `docs/DATABASE.md` (§1.1, §3, §4, new §5.6), `docs/SECURITY.md` (R4, F3, new S7, §3.2),
  `docs/ROADMAP.md` (P1-04, P1-05, P1-13, scope), `docs/UI_UX.md` (§2.9),
  `docs/ARCHITECTURE.md` and `docs/decisions/README.md` (ADR statuses),
  ADR-0025 and ADR-0027 (status line only), `docs/OPEN_QUESTIONS.md` (#83).

## 2. Decisions made during the task (user, task 019)

- Creation at sign-up: a trigger on `auth.users` (DATABASE.md had left the mechanism open).
- Username separate from the display name, with its rules → ADR-0033 (partially supersedes
  ADR-0025 and ADR-0027 item 3). Roommates see the username; sign-in stays email + password;
  `is_username_available` is the only function `anon` can execute.
- Details marked *(proposed)* in ADR-0033 (lower-case storage, the reserved list, `UTC`/`tr`
  fallbacks, trimming) were filled in by Claude and wait for review.

## 3. What was built

### Tables

| Table | Holds |
| --- | --- |
| `public.profiles` | One row per user: `username` (unique, lower case, 3–20 `a-z 0-9 _ .`), `display_name` (1–30, trimmed), `created_at` |
| `public.user_settings` | One row per user: `daily_goal_minutes`, `weekly_goal_minutes` (optional, > 0; unused until Phase 2), `timezone` (valid IANA name), `language` (`tr`/`en`), `updated_at` (set by a trigger) |
| `private.reserved_usernames` | The 36 reserved usernames; not exposed, no grants |

### RLS policies and grants

| Policy | Allows |
| --- | --- |
| `profiles: self can read` | A signed-in user reads only their own profile row. |
| `profiles: self can update` | A signed-in user updates only their own profile row, and only `username` and `display_name` (column grant). |
| `user_settings: self can read` | A signed-in user reads only their own settings row. |
| `user_settings: self can update` | A signed-in user updates only their own settings row, and only goals, timezone and language (column grant). |

No insert or delete policy or grant: rows are created by the sign-up trigger and removed
with the user (`on delete cascade`). `anon` has no table rights. Roommate read on
`profiles` comes with rooms in Phase 3.

### Functions and triggers

- `private.handle_new_user()` + trigger `on_auth_user_created` (after insert on
  `auth.users`): creates both rows from `raw_user_meta_data` (`username`, `timezone`,
  `language`).
- `private.profiles_before_write()`: trims and lower-cases the username, trims the display
  name, rejects reserved usernames (`23514`).
- `private.user_settings_before_write()`: rejects an unknown timezone (`23514`), sets
  `updated_at`.
- `private.normalize_username`, `private.is_reserved_username`, `private.is_valid_timezone`:
  helpers, no `EXECUTE` for API roles.
- `public.is_username_available(text)`: `true`/`false` only; granted to `anon` and
  `authenticated`.

## 4. Verification (local stack only)

| Check | Result |
| --- | --- |
| `supabase migration up` (local) | Applied `20261201163353_profiles_and_settings.sql` |
| `npm run test:db` | **84/84 pass** (23 database base + 61 profiles and settings) |
| Sign-up through the local Auth API (`/auth/v1/signup`, publishable key) | Valid username → HTTP 200; profile and settings created with the metadata values. Same username in upper case → HTTP 500 with body `{"code":"23505", …"profiles_username_key"…}`; no user created |
| `/rest/v1/rpc/is_username_available` without a session | `false` for the taken name, `true` for a free one |
| `/rest/v1/profiles` without a session | `42501 permission denied` |

The local test users were deleted afterwards.

What the pgTAP tests check (`profiles_and_settings_test.sql`):

- Structure: both tables exist; `profiles` has exactly 4 columns (SECURITY.md R4);
  `authenticated` cannot execute any function in `private`.
- Sign-up: both rows created; username trimmed and lower-cased; display name = username;
  settings from metadata; missing or invalid timezone/language → `UTC`/`tr`.
- Username rules at sign-up: missing, 2 or 21 characters, Turkish letters, space, hyphen,
  reserved (any case), taken (any case) → rejected, and no user is left behind; 20 valid
  characters → accepted.
- `anon`: cannot read either table; `is_username_available` answers correctly (free,
  taken, reserved, invalid, null).
- Self: reads only own rows; changes display name (Turkish letters, trimmed, 30 ok, 31 and
  empty rejected) and username (lower-cased; taken, reserved, invalid rejected); cannot
  change `user_id`, `created_at`, `updated_at`; cannot insert or delete; settings updates
  and their limits (goal 0 or negative, language `de`, timezone `Mars/Phobos` rejected;
  goal can be cleared).
- Another user's rows: updates have no effect and reads return nothing.
- `updated_at` set by the trigger; deleting the user deletes both rows; an old username is
  free after a change.

## 5. NOT done or NOT verified

- **Not pushed to the hosted project** (as asked). Steps below.
- Creating a trigger on `auth.users` on the hosted project is not verified yet (it worked
  locally; it is the pattern Supabase documents).
- Roommate read on `profiles` (Phase 3). Frontend, Zod schemas and i18n keys for usernames
  (P1-05, P1-13).
- The earlier claim (in a question to the user) that Supabase Auth returns only a generic
  "Database error saving new user" was **wrong for the local Auth server**: it returned
  the code `23505` and the constraint name. Not checked on the hosted project.

## 6. Hosted steps (for the user)

1. `npm run db:backup` — data dump to `backups/` (ADR-0030). If it fails, stop.
2. `npx supabase db push --remote --dry-run` — must list only
   `20261201163353_profiles_and_settings.sql`.
3. `npx supabase db push --remote`
4. `npx supabase migration list --remote` — the new migration has both a local and a remote
   time.
5. Optional, SQL Editor: `select count(*) from private.reserved_usernames;` → `36`, and
   `select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;`
   → includes `on_auth_user_created`.
