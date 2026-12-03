# 044 — P2-07 Session history UI

Date: 2026-12-03

(Translated to English from the user's Turkish prompt.)

> Start P2-07: the session history UI (UI_UX §2.4 card E and §4, K7–K9, the P2-06
> functions). Present a plan first; write it once approved.
> - On the Statistics page, a list of the sessions in the selected range (date, time,
>   duration, course/task, a "added manually" mark); paging or "more" when there are many
>   sessions.
> - Edit (start/end, course/task), add manually, delete (with a confirmation dialog). The
>   "add a session manually" button in the empty state is now visible.
> - K9: the form works in the user's saved timezone; if the browser's timezone differs, the
>   form says so. ADR-0036 chose not to do timezone calculations in TS: in the plan, propose
>   with options where the local time → timestamptz conversion is done (my preference: the
>   SQL side) and how non-existent/duplicate times at daylight-saving changes are handled.
> - Error mapping: turn TIMER_ERROR_CODES into a general API error mapping; clear TR/EN texts
>   for session_overlap, session_in_future, invalid_session_time, session_active,
>   session_not_found, task_course_mismatch.
> - After every edit/add/delete, ['stats'] is refreshed.
> - Accessibility: focus management and Esc in the dialog, labels, 44px, contrast rules.
> - Tests: Vitest, e2e (edit/add/delete, overlap error, an edit across midnight showing in the
>   chart), preview e2e (CSP), mutation check; check it yourself with 1280/1024 px
>   screenshots.
> Edit tool, explain before important commands, a migration only locally if needed. Do not
> commit.
