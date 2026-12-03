# 041 — Streak check (the "12-day streak" in the README screenshot)

Date: 2026-12-03

(Translated to English from the user's Turkish prompt.)

> Investigate the "12-day streak" difference: take the day-by-day minutes of the fake data in
> the screenshot from the local database with get_daily_minutes, calculate the expected streak
> by hand under the GAMIFICATION §4 rules (25 min threshold, 1 forgiveness per week, a
> forgiveness is not spent while the streak is 0, today is not counted as missed before it
> ends), and compare it with the result of get_streak.
> - If it matches: explain why your expectation was 10; no code changes.
> - If it does not: find the bug, first write a failing pgTAP test, then fix it (new
>   migration, local only), and do a mutation check.
> Do not add the screenshot script permanently under tools/ for now. Do not commit; give a
> short report.
