# 024 — Sessions: database (P1-09) (v2)

Date: 2026-12-01 · Prompt: [`../prompts/024-sessions-database-v2.md`](../prompts/024-sessions-database-v2.md)
· Previous round: [`024-sessions-database.md`](024-sessions-database.md)

## 1. Files

- Changed: `docs/CURRENT_STATE.md` (P1-09 done and pushed).
- New: this report and its prompt.

## 2. Hosted push (run by the user, reported as done by the user)

| Step | Result |
| --- | --- |
| `npm run db:backup` | `backups/2026-12-01-2333-hosted-data.sql`, 5,560 bytes. Checked by Claude without printing values: 1 `INSERT`, into `private.reserved_usernames`; **0** `CREATE`/`ALTER`/`DROP`/`GRANT`/`REVOKE`/`COMMENT ON` → data only |
| `db push --remote --dry-run` | Done (user) |
| `db push --remote` | Done (user) |
| `migration list --remote` | Done (user) |

The outputs of the last three steps were not seen by Claude.

## 3. P1-09 status

Done: built and tested locally (74 new pgTAP tests, 218/218), pushed to the hosted project.
ROADMAP test column: constraints, `23P01` and RLS are covered by `sessions_test.sql`.
