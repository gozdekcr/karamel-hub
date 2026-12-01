# 019 — Profiles and settings (P1-04) (v3)

Date: 2026-12-01 · Prompt: [`../prompts/019-profiles-and-settings-v3.md`](../prompts/019-profiles-and-settings-v3.md)
· Previous rounds: [`019-profiles-and-settings.md`](019-profiles-and-settings.md),
[`019-profiles-and-settings-v2.md`](019-profiles-and-settings-v2.md)

## 1. Files

- Changed: `docs/CURRENT_STATE.md` (header: P1-04 done, every migration on the hosted
  project).
- New: this report and its prompt.

## 2. Hosted push (run by the user, results reported by the user)

| Step | Result |
| --- | --- |
| `npm run db:backup` | Succeeded: `backups/2026-12-01-1945-hosted-data.sql`, 4,564 bytes. Checked by Claude without printing values: **0** `INSERT`/`COPY`, **0** `CREATE`/`ALTER`/`DROP`/`GRANT`/`REVOKE`/`COMMENT ON` → data only, no user data yet (same as the earlier dumps) |
| `db push --remote --dry-run` | Listed only `20261201163353_profiles_and_settings.sql` |
| `db push --remote` | Applied without errors |
| `migration list --remote` | All three migrations are both Local and Remote |
| SQL Editor | `private.reserved_usernames` has 36 rows; trigger `on_auth_user_created` exists on `auth.users`; `is_username_available('a..b')` = `false` |

With this, the round-1 open item "creating a trigger on `auth.users` on the hosted project"
is verified.

## 3. P1-04 status

Done: built and tested locally (92/92 pgTAP, round 2), pushed to the hosted project (this
round). ROADMAP test column: self-only settings, profile readable by self, username rules
and creation at sign-up are covered by `profiles_and_settings_test.sql`.

## 4. NOT done or NOT verified

- **No sign-up on the hosted project yet**: the trigger exists there, but creating a user
  through the hosted Auth server (and the error it returns for a taken username) is first
  exercised in P1-05.
- pgTAP tests were not run against the hosted project (they run on the local stack only).
- Restoring a backup is still untested (the dumps hold no rows yet).
