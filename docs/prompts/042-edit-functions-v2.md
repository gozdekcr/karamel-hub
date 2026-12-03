# 042 — P2-06 Edit functions (v2)

Date: 2026-12-03

(Translated to English from the user's Turkish prompt.)

> The plan is approved.
> 1. Overlap: session_overlap (P0001); update DATABASE §5.2.
> 2. add_manual_session has no mode parameter; always free.
> Extra check: is it guaranteed, when session_details is updated, that the task belongs to the
> chosen course? (E.g. the course is Calculus, the task is one of Physics' tasks.) Compare with
> the rule in start_session and add_manual_session, and test it with pgTAP. If this
> inconsistency is possible with the direct update, present the options and your
> recommendation to me before writing.
> Start writing. Edit tool, explain before important commands, local only, mutation check. Do
> not commit; present the report.
