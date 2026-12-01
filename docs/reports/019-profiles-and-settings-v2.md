# 019 — Profiles and settings (P1-04) (v2)

Date: 2026-12-01 · Prompt: [`../prompts/019-profiles-and-settings-v2.md`](../prompts/019-profiles-and-settings-v2.md)
· Previous round: [`019-profiles-and-settings.md`](019-profiles-and-settings.md)

## 1. Files

- Changed: `supabase/migrations/20261201163353_profiles_and_settings.sql` (same file; not on
  the hosted project yet), `supabase/tests/profiles_and_settings_test.sql`,
  `docs/decisions/0033-usernames.md` (not committed yet, edited directly),
  `docs/decisions/README.md`, `docs/CURRENT_STATE.md`, `docs/DATABASE.md`, `docs/UI_UX.md`,
  `docs/ROADMAP.md`, `docs/OPEN_QUESTIONS.md`.

## 2. What was done

- ADR-0033: the proposed details (lower-case storage, reserved list, `UTC`/`tr` fallbacks,
  trimmed display name) are accepted; the *(proposed)* markers are removed; open points:
  none.
- **Dot rule** (user, task 019-v2): no dot at the start or the end, no two dots in a row.
  - `profiles`: the format `CHECK` is now named `profiles_username_format` and reads
    `username ~ '^[a-z0-9_.]{3,20}$' and username !~ '(^\.|\.$|\.\.)'`. It covers the sign-up
    trigger (its insert goes through the `CHECK`) and username changes.
  - `private.reserved_usernames`: same `CHECK`.
  - New helper `private.is_valid_username(text)` with the same rule, used by
    `is_username_available`. The `CHECK` keeps the rule inline instead of calling the helper,
    so a `CHECK` never depends on a `private` function that `authenticated` cannot execute.
- #83 answered: the first-login display-name step stays, pre-filled with the username
  (UI_UX.md §3.1, CURRENT_STATE "First login", ROADMAP P5-01; removed from the open list).
- ROADMAP P5-07: a limit on how often the username can be changed, and a review of
  `is_username_available` (S7).
- The migration file had CRLF line endings after the first round (a script of Claude's
  wrote it that way); it is LF again, as `.gitattributes` requires.

## 3. Verification (local stack only)

| Check | Result |
| --- | --- |
| `supabase db reset` (local only) | All three migrations applied from an empty database without errors |
| `npm run test:db` | **92/92 pass** (23 database base + 69 profiles and settings) |

New tests (8): sign-up rejected for `.cagla`, `cagla.`, `ca..gla`; a username change to
`cagla..k` rejected; `is_username_available` returns `false` for `.abc`, `abc.`, `a..bc` and
`true` for `a.b.c`.

Not done: the HTTP sign-up check of round 1 was not repeated (the pgTAP tests cover the
rules). Nothing was sent to the hosted project.

## 4. Hosted steps (for the user)

1. `npm run db:backup` — if it fails, stop.
2. `npx supabase db push --remote --dry-run` — must list only
   `20261201163353_profiles_and_settings.sql`.
3. `npx supabase db push --remote`
4. `npx supabase migration list --remote` — the new migration has a local and a remote time.
5. Optional, SQL Editor: `select count(*) from private.reserved_usernames;` → `36`;
   `select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;`
   → includes `on_auth_user_created`; `select public.is_username_available('a..b');` → `false`.
