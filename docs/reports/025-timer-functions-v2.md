# 025 — Timer functions (P1-10) (v2)

Date: 2026-12-01 · Prompt: [`../prompts/025-timer-functions-v2.md`](../prompts/025-timer-functions-v2.md)
· Previous round: [`025-timer-functions.md`](025-timer-functions.md)

## 1. Files

- Changed:
  - `docs/DATABASE.md` §5.1: the pause-by-mode rule and the error-code rule are now user
    decisions (task 025-v2); later API functions use the same error rule.
  - `docs/UI_UX.md` §3.3: no manual pause in Pomodoro.
  - `docs/CURRENT_STATE.md`: P1-10 pushed; Pomodoro row says no manual pause.
- New: this report and its prompt.

## 2. Hosted push (run by the user)

Correction (task 025-v3): when this round was first written, the user had reported the
hosted steps as done, but the push had not been run yet; the earlier note here about a
missing backup file came from that and is removed. The user then ran the steps in this order: `npm run db:backup` →
`db push --remote --dry-run` → `db push --remote` → `migration list --remote`.

| Step | Result |
| --- | --- |
| `npm run db:backup` | `backups/2026-12-01-2346-hosted-data.sql`, 5,834 bytes. Checked by Claude without printing values: 1 `INSERT`, into `private.reserved_usernames`; **0** `CREATE`/`ALTER`/`DROP`/`GRANT`/`REVOKE`/`COMMENT ON` → data only |
| `db push --remote --dry-run` | Done (user) |
| `db push --remote` | Done (user) |
| `migration list --remote` | Done (user) |

The outputs of the last three steps were not seen by Claude.

## 3. P1-10 status

Done: built and tested locally (74 new pgTAP tests, 292/292), pushed to the hosted project.
ROADMAP test column: `auth.uid()` checks, server time, double end and `at` validation are
covered by `timer_functions_test.sql`.
