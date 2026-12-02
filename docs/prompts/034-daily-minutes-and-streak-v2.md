# 034 — P2-01 Daily minutes and streak (SQL) (v2)

Date: 2026-12-02

(Translated to English from the user's Turkish prompt.)

> The plan is approved. Decisions:
> 1. I accept ADR-0036: make it Accepted, make ADR-0024 "Partially superseded by
>    ADR-0036", remove the "(ADR-0036 Proposed)" marks in the documents. Add a note for
>    P2-05: today's seconds of the live session are calculated with the clock corrected by
>    the server_time() offset, as in Phase 1.
> 2. (b) Forgiveness only protects a running streak; a day missed while the streak is 0
>    does not use the forgiveness. Add it to GAMIFICATION §4 as an example.
> 3. At most 366 days for get_daily_minutes.
>
> Add to the tests: a session that crosses midnight and is still running. While it runs,
> the previous day is not counted; once the session ends, the previous day's minutes and
> the streak are calculated correctly.
>
> Edit the files with the Edit tool, do not use scripts. Explain before every important
> command. Do not push to the hosted project. Do not commit; present the report.
