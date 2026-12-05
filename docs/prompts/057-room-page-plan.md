# 057 — Room page (P3-07): plan round

Karamel-hub, P3-07 plan round, do not write code. First read CLAUDE.md,
docs/CURRENT_STATE.md, docs/ROADMAP.md (Phase 3), the reports docs/reports/046, 047, 053,
054, 055, ADR-0014, 0017, 0039, 0040, DATABASE §5.8 and §6, SECURITY and UI_UX §2.6.

P3-07: the room page (decisions of 047).
- Members and live status: Presence (online), sessions/session_pauses listeners on the
  user:<uid> channel (studying/paused, the 1-minute grace of R1, R6: an event only
  triggers a refetch), former members as "Former member".
- Statistics: the get_room_stats client, week/month, per member and shared time, the live
  part (domain/rooms roomTotals, server time).
- Chat: room_messages on the room:<id> channel, the latest 50 + "Load older", Enter sends /
  Shift+Enter new line, role="log", 500 characters, "↓ New messages".
- Accessibility: the summary announcement (at most every 30 s, only when a count changes),
  status marks that do not rely on colour.
- The message-quota note in ROADMAP and the removeAllChannels backstop from P3-06: a test
  for room channels.
- Tests: Vitest, two-user e2e (B starts a session → A sees it live; B ends it → the status
  goes away; messaging; a removed member), preview (CSP), mutation, 1280/1024 screenshots.

List the files, the channel structure and the ambiguous points with options and your
recommendation. Present the plan. Do not commit. Edit files with the Edit tool; explain
before running important commands.
