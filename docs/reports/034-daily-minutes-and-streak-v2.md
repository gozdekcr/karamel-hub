# 034 — P2-01 Daily minutes and streak (SQL) (v2)

Date: 2026-12-02 · Prompts: `034-daily-minutes-and-streak.md` (plan),
`034-daily-minutes-and-streak-v2.md` (approval and build)

## 1. Files

| File | Change |
| --- | --- |
| `supabase/migrations/20261202154029_daily_minutes_and_streak.sql` | New: `private.user_timezone`, `private.daily_study_seconds`, `private.streak`; `public.get_daily_minutes`, `public.get_streak`, `public.get_today`; grants |
| `supabase/tests/daily_minutes_and_streak_test.sql` | New: 57 pgTAP tests |
| `docs/decisions/0036-daily-minutes-from-sql.md` | Accepted (task 034-v2); live part uses the `server_time()` offset; open points closed |
| `docs/decisions/0024-gamification-catalog-in-database.md` | Status: partially superseded by ADR-0036 |
| `docs/DATABASE.md` | §5.7 rewritten with the built functions; §7 without "Proposed"; streak rule (forgiveness only while a streak runs) |
| `docs/GAMIFICATION.md` | §4: forgiveness rule and streak example row 5 |
| `docs/UI_UX.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md` | "Proposed" marks removed; P2-05 note on the `server_time()` offset; P2-01 streak rule |
| `docs/CURRENT_STATE.md` | P2-01 done locally; ADR-0036 accepted, ADR-0024 partially superseded; streak row; hosted migrations: 7 of 8 |
| `docs/SECURITY.md` | §3.3 `pause_session` item: verified by a test run; §3.1: P2-01 functions in the `search_path` and `private` items |

## 2. Verification

- `npx supabase migration up --local` applied the migration to the local stack only.
- `npm run test:db` (`supabase test db`, local stack): **7 files, 356 tests, all passed**
  (`daily_minutes_and_streak_test.sql` 57, `timer_functions_test.sql` 74 included).
- Not run: Vitest, Playwright, typecheck, lint — no TypeScript changed in this task.
- Not done: no mutation check (changing a function on purpose to see a test fail).
- Not done: nothing was sent to the hosted project.

## 3. Hosted steps (the user)

1. `npm run db:backup` (stop if it fails).
2. `npx supabase db push --remote --dry-run` → only `20261202154029_daily_minutes_and_streak.sql` listed.
3. `npx supabase db push --remote`.
4. `npx supabase migration list --remote` → 8 migrations on both sides.

## 4. Known limits

- The live part and day changes are the client's job (P2-02, P2-05): `get_today` gives
  `day_ends_at` for the refetch.
- A session still running is not in any day until it ends (K3); earlier days of a session
  that has run past midnight appear after it ends (ADR-0036 consequence, tested).
- The streak walks every day from the user's first session; fine at the expected scale
  (DATABASE.md §8 "Performance").
