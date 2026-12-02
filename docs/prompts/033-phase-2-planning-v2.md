# 033 — Phase 2 planning (v2)

Date: 2026-12-02

(Translated to English from the user's Turkish prompt.)

> Decisions:
> - K1: (b) SQL is the single source of daily minutes. Write a new ADR (Proposed) that
>   changes the "charts in TS" item of ADR-0024; it becomes Accepted when I approve it. TS
>   adds today's part of the live session.
> - K2: Within a day, seconds are summed, then rounded down. Coins stay per session.
> - K3: (a) Only finished sessions count toward the streak. In addition, show a ✓ when the
>   ring passes 25 min (add a note to P2-05).
> - K4: Daily ≤ 1440, weekly ≤ 10080; hours + minutes in the UI, stored as minutes.
> - K5: (a) Cards whose phase has not come yet are not shown.
> - K6: P2-04 is done in two rounds (first a screen proposal, then code).
> - K7: A manually added session does not ask for a mode; `free` is sent.
> - K8: In P2-07 the course and the task can be changed too.
> - K9: The form works in the saved timezone; if the browser's timezone differs, the form
>   says so.
> - Technical note accepted: core functions in the private schema, public wrappers with
>   auth.uid(). Revoke EXECUTE on the private functions from PUBLIC/anon/authenticated and
>   test this with pgTAP.
>
> Documents: treat Phase 1 as "complete, with the friends' sign-up window remaining as an
> open step"; switch CURRENT_STATE, WORKFLOW and CLAUDE.md to Phase 2. Record the decisions
> in the related documents (DATABASE §7, GAMIFICATION, UI_UX, ROADMAP). Verify the
> pause_session item in SECURITY §3.3 by looking at the tests; if it is correct, tick it.
>
> In this step only documents and the ADR; do not move on to the P2-01 code. Explain before
> important commands. Do not commit; present the report.
