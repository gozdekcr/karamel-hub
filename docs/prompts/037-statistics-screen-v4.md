# 037 — P2-04 Statistics screen (v4: round 2, build)

Date: 2026-12-02

(Translated to English from the user's Turkish prompt.)

> The plan is approved.
> 1. Yes: moving the hooks to data/ and refreshing ['stats'] when a session ends are part of
>    this task.
> 2. Yes, with one rule: the current day and week have not ended yet, so if the goal was met
>    it counts (numerator and denominator); if it was not met it does not count at all (the
>    same logic as "today is not missed until it ends"). This applies to the daily goal tile
>    ("on Y of X days") and the weekly goal tile ("in N of M weeks"). The daily average stays
>    as in D9. Add the rule to UI_UX §2.4 and the 037 report as D11, test it in Vitest with
>    edge cases (today met / not met, this week met / not met) and add it to the mutation
>    list.
> Start writing. Edit tool, explain before important commands, do not push to the hosted
> project. Do not commit; present the report.
