# 037 — P2-04 Statistics screen (v3: ADR-0037 accepted, round 2 plan)

Date: 2026-12-02

(Translated to English from the user's Turkish prompt.)

> I approve ADR-0037: make it Accepted, and set ADR-0015's status to "Partially superseded
> by ADR-0037".
> Update the documents: add the 0036 row to the ADR index and fix 0024's status; update
> UI_UX §2.4/§4, ROADMAP P2-04, CURRENT_STATE and DATABASE §7 according to decisions D1–D10
> in the 037 report.
>
> Then start P2-04 round 2. First present a short file plan (migration, domain, data,
> features, tests); write it once approved:
> - get_course_minutes migration + pgTAP (local only).
> - domain/stats: chart scale/axis calculations, the daily average (D9), the weekly goal in
>   the month view.
> - The live part is needed on this screen too; if moving useActiveSession and the clock
>   offset hook to data/ is taken from P2-05 into this task, say so in the plan.
> - Statistics page: range bar (in the address bar), summary tiles, SVG chart + "Show as
>   table", course list, empty state. TR/EN, 44px, contrast rules.
> - Tests: Vitest, pgTAP, e2e, preview e2e (CSP), mutation check.
> Edit tool, explain before important commands, do not push to the hosted project. Do not
> commit.
