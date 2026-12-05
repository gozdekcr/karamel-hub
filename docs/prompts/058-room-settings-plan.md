# 058 — Room settings panel (P3-08): plan round

P3-08 plan round, no code: the room settings panel (decisions of 047, U2, U3, U5, U6,
ADR-0014, ADR-0038, the P3-03 functions).
- Dialog content: room name (can it be changed? if there is no function, propose one),
  member limit, regenerate the invite link, member list (make owner / take it back,
  remove), creator handover, leave the room (if the last member, a "the room is deleted"
  warning), delete the room.
- Controls shown or hidden by permission (creator, owner, member).
- Confirmation dialogs: U5 (remove, leave) and the ROADMAP note: reconsider a confirmation
  for deleting the room; write the options and your recommendation.
- The ROADMAP note: letting other members know live when a member is removed; options and
  your recommendation.
- Tests: Vitest, two/three-user e2e, preview (CSP), mutation, 1280/1024 screenshots.
List the ambiguous points with options and your recommendation. Present the plan. Do not
commit. Edit files with the Edit tool.
