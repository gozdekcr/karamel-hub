# 037 — P2-04 Statistics screen, round 1 (v2)

Date: 2026-12-02

(Translated to English from the user's Turkish prompt.)

> The proposal is approved:
> - K6: all recommendations 1–5 are accepted (Week/Month + arrows, the range in the address
>   bar; plain HTML horizontal course bars; "No course" last; archived courses "(archived)";
>   today's bar also shows the live part).
> - get_course_minutes as proposed, no private core.
> - No manual-add button in the empty state until P2-07. In the month view, the weekly goal
>   uses the full weeks touching the month.
> - The daily average is divided by the days of the current range that have passed up to
>   today (future days are not counted).
> - Chart: a hand-written SVG bar chart instead of Recharts. Write a new ADR (Proposed) that
>   changes the chart-library item of ADR-0015; reasons: a single simple chart, bundle size,
>   accessibility.
> In this round only write the ADR and update the 037 report with the "Accepted" decisions;
> do not move on to round 2's code. Do not commit.
