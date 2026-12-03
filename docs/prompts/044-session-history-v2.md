# 044 — P2-07 Session history UI (v2)

Date: 2026-12-03

(Translated to English from the user's Turkish prompt.)

> The plan is approved; all four decisions are accepted:
> 1. The conversion is in SQL, with *_local wrappers (A).
> 2. A non-existent time → invalid_local_time; a duplicate time → the first occurrence; if the
>    end falls before the start, the second occurrence.
> 3. The edit is atomic: edit_session_local saves the times and the course/task in one call.
>    Write this reading of K8 into DATABASE §5.2 and UI_UX §2.4.
> 4. List: finished sessions that intersect the range, pages of 20, "Show more", the mode is
>    shown, no active session.
> Note: this migration and the P2-06 one will go to the cloud together, when I change
> networks; so local only.
> Start writing. Edit tool, explain before important commands, mutation check, do not commit,
> present the report.
