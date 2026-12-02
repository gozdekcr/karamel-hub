# 039 — P2-08 General error helper

Date: 2026-12-03 · Prompt: `039-api-error-helper.md`

## 1. Files

| File | Change |
| --- | --- |
| `supabase/migrations/20261202220758_general_error_helper.sql` (new) | Creates `private.raise_api_error`, revokes it from PUBLIC/anon/authenticated, replaces its 8 callers with `create or replace` (bodies the same apart from the name), drops `private.raise_timer_error`. **Applied locally only** |
| `supabase/tests/api_error_test.sql` (new) | pgTAP, 15 tests (§2) |
| `docs/DATABASE.md` §5.1 | The helper, the migration, the rule for new functions |
| `docs/ROADMAP.md` P2-08, `docs/CURRENT_STATE.md` | Done locally, not pushed |

Old migrations and existing tests are unchanged (`git status`: only the two new files
under `supabase/`).

## 2. Affected functions and how they were checked

The affected functions were found through `pg_proc` (`prosrc` containing
`raise_timer_error`), not only from the ROADMAP list. That turned up an eighth function the
ROADMAP did not name: `get_course_minutes` (P2-04).

| Function | security definer | search_path | EXECUTE |
| --- | --- | --- | --- |
| `private.require_user()` | no | `''` | postgres only |
| `private.lock_active_session(uuid)` | no | `''` | postgres only |
| `public.start_session(text, uuid, uuid)` | yes | `''` | authenticated |
| `public.pause_session(timestamptz)` | yes | `''` | authenticated |
| `public.resume_session()` | yes | `''` | authenticated |
| `public.end_session(timestamptz)` | yes | `''` | authenticated |
| `public.get_daily_minutes(date, date)` | yes | `''` | authenticated |
| `public.get_course_minutes(date, date)` | yes | `''` | authenticated |

**Before/after snapshot.** One query was run before and after the migration and the two
outputs compared with `diff`; the output was **empty**. Per function, the query records:

- signature and owner;
- `prosecdef`, `proconfig`, `proacl`;
- volatility and parallel safety;
- return type and argument defaults;
- comment;
- `md5` of the body, with the old name replaced by the new one.

Identical body hashes mean nothing but the name changed. After the migration only
`private.raise_api_error(text)` exists, with ACL `{postgres=X/postgres}` (the same as the
old helper).

## 3. Tests (run locally)

- `npx supabase migration up` (local stack only).
- `npm run test:db`: 10 files, **399** tests, PASS (384 existing, unchanged, + 15 new).
- `api_error_test.sql` checks:
  - the old helper is gone;
  - no body in any non-system schema calls it (`pg_proc`);
  - the new helper exists;
  - no EXECUTE for PUBLIC, anon or authenticated;
  - the helper is not security definer and has `search_path=""`;
  - it raises `P0001` with the code as the message;
  - the 8 callers use the new helper and keep security definer, search_path and grants
    (authenticated yes for the 6 API functions, no for the 2 private ones; anon no);
  - through the API: `not_signed_in`, `invalid_mode`, `no_active_session`,
    `invalid_date_range`, `date_range_too_long` with `P0001`, and a valid call still works.
- `npm run test:e2e`: 18 passed, 1 skipped (CSP, preview only). The timer UI still gets its
  codes.
- While writing the test, `results_eq` failed on the "C" collation of `pg_proc` columns.
  It was fixed in the test with `collate "default"`; the migration was not touched.

## 4. Not done

- **Not pushed to the hosted project** (the user's step). `db push` applies migrations in
  order. This one replaces `get_daily_minutes` and `get_course_minutes`, so the P2-01 and
  P2-04 migrations must be on the hosted project first (they go first anyway if still
  pending). Steps: `npm run db:backup`, `npx supabase db push --remote --dry-run`, then
  `npx supabase db push --remote`.
- No mutation check (not asked).

## 5. Contradictions / suggestions

- The ROADMAP list did not include `get_course_minutes` (it came later, in task 037); it was
  included.
- Suggestion: P2-06's new functions use `private.raise_api_error` (noted in DATABASE.md).

Suggested commit message: `feat(db): general error helper raise_api_error (P2-08)`
