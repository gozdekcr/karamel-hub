# 034 — P2-01 Daily minutes and streak (SQL) (v3): mutation check

Date: 2026-12-02 · Prompt: `034-daily-minutes-and-streak-v3.md`

## Method

The pgTAP tests check the database, not the file. For each mutation: the migration
`20261202154029_daily_minutes_and_streak.sql` was changed with the Edit tool; in the local
database container (`supabase_db_karamel-hub`) only the six P2-01 functions were dropped and
the changed file was run again, in one transaction (`psql -1`, `ON_ERROR_STOP`); then
`npm run test:db`. No table or data was touched, no reset, nothing sent to the hosted
project. Before the first mutation the file was copied to the session scratchpad
(SHA-256 `ec44e8cd…`).

## Results

| # | Mutation | Failed tests |
| --- | --- | --- |
| 1 | Forgiveness: `elsif v_streak > 0` → `else` (a miss at streak 0 uses the forgiveness) | 1 of 57: #25 (row 5: have (3,3), want (5,5)) |
| 2 | Rounding: minutes = `round(seconds ÷ 60)` instead of rounding down | 2 of 57: #14 (have 26, want 25), #15 (streak have (2,2), want (1,1)) |
| 3 | Midnight split: day boundaries in UTC instead of the user's timezone | 6 of 57: #12 (midnight examples), #16 (pause across midnight), #18, #19 (DST days), #34, #55 (running session across midnight) |

After the mutations the file was restored with the Edit tool: `cmp` against the copy found
no difference, the SHA-256 was the same, no `MUTATION` mark left. The original functions
were loaded again the same way and `npm run test:db` passed: **7 files, 356 tests**.
The copy was deleted.

## Notes

- Mutation 1 is caught by one test only (row 5). It is the test of the rule decided in
  task 034-v2, so it is the expected one.
- ROADMAP: **P2-08** General error helper (small) added; new migration only, best before
  P2-06.
