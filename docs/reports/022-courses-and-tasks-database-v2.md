# 022 — Courses and tasks: database (P1-07) (v2)

Date: 2026-12-01 · Prompt: [`../prompts/022-courses-and-tasks-database-v2.md`](../prompts/022-courses-and-tasks-database-v2.md)
· Previous round: [`022-courses-and-tasks-database.md`](022-courses-and-tasks-database.md)

## 1. Files

- Changed:
  - `docs/WORKFLOW.md` (definition of done): every hosted CLI command carries `--remote`.
  - `docs/OPEN_QUESTIONS.md`: #84, the `İ` known limitation.
  - `docs/DATABASE.md` §3: the unique-name row points to #84.
  - `docs/CURRENT_STATE.md`: P1-07 done and pushed.
- New: this report and its prompt.

## 2. Hosted push (run by the user, results reported by the user)

| Step | Result |
| --- | --- |
| `npm run db:backup` | Succeeded: `backups/2026-12-01-2228-hosted-data.sql`, 5,390 bytes. Checked by Claude without printing values: 1 `INSERT`, into `private.reserved_usernames` (the P1-04 list); **0** `CREATE`/`ALTER`/`DROP`/`GRANT`/`REVOKE`/`COMMENT ON` → data only, no user data |
| `db push --remote --dry-run` | Done (user) |
| `db push --remote` | Done (user) |
| `migration list --remote` | Done (user) |

Round 1 gave these steps without `--remote`; with Supabase CLI 3.3 they would have targeted
the local stack. The user ran them with `--remote`. WORKFLOW.md now says so.

## 3. P1-07 status

Done: built and tested locally (52 new pgTAP tests, 144/144), pushed to the hosted project.
ROADMAP test column: self-only access and foreign keys are covered by
`courses_and_tasks_test.sql`.

## 4. Known limitation

Turkish `İ` in case-insensitive course names: OPEN_QUESTIONS #84 (ICU collation later).
