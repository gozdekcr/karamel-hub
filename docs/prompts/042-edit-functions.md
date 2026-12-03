# 042 — P2-06 Edit functions

Date: 2026-12-03

(Translated to English from the user's Turkish prompt.)

> Start P2-06: session edit functions (ROADMAP, DATABASE §5.2, K7, ADR-0016).
> - Present a plan first; write it once approved: edit_session (start/end; pauses are clipped
>   to the new range), add_manual_session (no mode is asked; free; is_manual = true),
>   delete_session. Inputs, outputs, permissions, migration name.
> - Rules: no future times, start before end, sessions do not overlap (23P01 → a clear error
>   code), only your own finished sessions; the active session is not edited or deleted with
>   these functions (explain in the plan). No coin calculation. Errors via
>   private.raise_api_error.
> - Course/task change (K8) goes through session_details; state in the plan whether a separate
>   function is needed for it.
> - pgTAP: boundary cases for every rule, pause clipping (a pause entirely outside is deleted,
>   one partly inside is clipped), another user's session, permissions, and how an edit that
>   crosses midnight shows in get_daily_minutes and the streak. Mutation check.
> - Local only. Edit tool; explain before important commands. Do not commit.
