# 038 — P2-05 Home cards (v2: plan approved)

Date: 2026-12-03

(Translated to English from the user's Turkish prompt.)

> The plan is approved. Choices:
> 1. Tasks 1 column, calendar 2 columns.
> 2. (a) 1–4 dots under the day; the label and the tooltip stay too.
> 3. Yes, the calendar heading goes to /statistics?view=month.
> 4. Yes, the duration format moves to shared/ + the common namespace; Statistics uses it
>    too.
> 5. Yes, tasks can be checked on Home; ['tasks'] and useSetTaskDone move to data/courses.
>    At most 6 tasks, more → "+N more tasks" → Courses.
> Additions:
> - Tasks of archived courses do not appear in today's tasks; test with Vitest and e2e, add
>   it to the mutation list.
> - With a streak of 0 the badge shows an encouraging text, not a negative one (e.g. "Study
>   25 min today to start a streak"); if the longest streak is above 0, show it too. TR/EN.
> Record the decisions in UI_UX §2.2. Start writing. Edit tool, explain before important
> commands, do not commit, present the report.
