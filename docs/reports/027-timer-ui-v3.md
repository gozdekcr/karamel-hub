# 027 — Timer UI (P1-12), v3

Date: 2026-12-02 · Prompt: [027-timer-ui-v3.md](../prompts/027-timer-ui-v3.md)

## 1. Hosted push (done by the user)

Reported by the user; Claude did not run these commands and did not see their output.

1. `npm run db:backup` — the hosted data was dumped to `backups/` (git-ignored).
2. `npx supabase db push --remote --dry-run` — only `20261202095101_server_time.sql`.
3. `npx supabase db push --remote` — applied.
4. `npx supabase migration list --remote` — 7 migrations, present in both the local and
   the remote column (the repo has 7 files in `supabase/migrations/`).

## 2. Documents updated

- `CURRENT_STATE.md`: P1-12 "done and pushed to the hosted project"; the hosted project has
  every migration (7).

## 3. P1-12 summary (tasks 027 – 027-v3)

- Timer card on Home, timer strip with Stop and Continue, automatic Pomodoro break,
  `server_time()` for the clock offset ([027](027-timer-ui.md), [027-v2](027-timer-ui-v2.md)).
- Tests on the local stack: pgTAP 299, Vitest 182, Playwright 14, all passing (task 027-v2).

## 4. Not done / not verified

- The timer has not been tried in the browser against the hosted project (the app is not
  deployed yet; P1-14), and not in CI.
