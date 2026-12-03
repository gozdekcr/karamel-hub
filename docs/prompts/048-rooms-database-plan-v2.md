The plan is approved.

- Q1: (b); in addition a partial unique index (room_id) where role = 'owner' and
  left_at is null for "at most one open owner"; "at least one" with the deferred
  trigger. A cascade exception when the room is deleted. Test both with pgTAP and
  mutation.
- Q2 (a), Q3 (a), Q4 (a).
- Chat history: a new member also sees the messages from before they joined (a
  deliberate decision; write it into DATABASE/UI_UX).
- profiles: list the columns that will be opened to roommates; if there is any column
  other than the username and the display name, ask me before writing.

Start writing: local only, Edit tool, explain before important commands, mutation check.
Do not commit, present the report.
