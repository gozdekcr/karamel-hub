# 036 — P2-03 Goals

Date: 2026-12-02

(Translated to English from the user's Turkish prompt.)

> Start P2-03: goals (UI_UX §2.9, the K4 bounds in DATABASE).
> - First present a short plan (files, migration, form behaviour); write it once I approve.
> - Migration: daily ≤ 1440, weekly ≤ 10080 constraint; test the boundary values with pgTAP
>   (0, 1, upper bound, upper bound + 1, null). Apply locally only; do not push to the
>   hosted project.
> - Settings: daily and weekly goal, hours + minutes fields, stored as minutes; leaving it
>   empty clears the goal. Zod with the same bounds; error texts TR/EN.
> - Accessibility: labels, 44px targets, contrast rules (#75).
> - Tests: Vitest (conversion and validation), e2e (save a goal, reload the page, does it
>   persist; clear it), no CSP violation in the preview e2e. Mutation check.
> - Edit the files with the Edit tool, explain before important commands. Do not commit;
>   present the report.
