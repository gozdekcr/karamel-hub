Phase 2 is done locally. Let's plan Phase 3 (rooms); do not write code.

- Read CLAUDE.md, CURRENT_STATE, ROADMAP (Phase 3), the room-related ADRs, DATABASE,
  SECURITY, UI_UX and GAMIFICATION.
- Summarise the Phase 3 tasks in order: what each does, what it depends on, whether it
  needs a migration. Include P3-00 (CLI update).
- Visibility table: exactly what a room member can see about the other members, and what
  they can never see (courses/tasks never; email never; etc.). For each row, write which
  mechanism will enforce it (RLS, function, Realtime channel authorization).
- Threat list: the invite link being guessed/leaked and revoked, a race on the member
  limit, cutting off the access of a member who left or was removed, handing over
  ownership, unauthorized subscription to Realtime channels, chat abuse and row limits
  (F-8). For each, the proposed measure.
- How the multi-user tests will be written (two or three users in pgTAP, two browser
  contexts in e2e, a Realtime test).
- List the points the documents have not decided, with options and your recommendation
  (K1, K2…); I will decide.
- A proposal for the first task.

Do not commit.
