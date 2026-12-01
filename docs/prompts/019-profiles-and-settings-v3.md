# 019 — Profiles and settings (P1-04) (v3)

Date: 2026-12-01

(Translated to English from the user's Turkish prompt.)

> The push to the hosted project is done:
> - `npm run db:backup`: succeeded, `backups/2026-12-01-1945-hosted-data.sql` (4564 bytes).
> - dry-run: only `20261201163353_profiles_and_settings.sql`.
> - db push: applied without errors.
> - `migration list --remote`: all three migrations are both Local and Remote.
> - SQL checks: `reserved_usernames` = 36; the `on_auth_user_created` trigger exists;
>   `is_username_available('a..b')` = false.
> Complete the report with these results. Do not commit.
