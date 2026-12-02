# 035 — P2-02 Statistics logic

Date: 2026-12-02

(Translated to English from the user's Turkish prompt.)

> Start P2-02: statistics logic, following ADR-0036.
> - First present a plan; write it once I approve:
>   - src/domain/stats: pure functions (week/month totals from daily minutes, goal met,
>     calendar tone, today's minutes of the live session). No timezone arithmetic; day
>     boundaries come from get_today, the live time uses the clock corrected by the
>     server_time() offset.
>   - src/data: Zod schemas and query hooks for get_daily_minutes, get_streak, get_today
>     (ADR-0034).
>   - No UI in this task.
> - In the plan, clearly separate which part is done in P2-02 and which in P2-03/P2-05.
> - Vitest tests: boundary values (exactly 25 min, no goal, midnight inside a pause, a
>   session that started before today), then a mutation check.
> - Edit the files with the Edit tool. Explain before important commands. Do not commit;
>   present the report.
