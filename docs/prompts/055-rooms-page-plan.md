# 055 — Rooms page and invite flow (P3-06): plan round

I approve leaving the client part of P3-05 to P3-07.

P3-06 plan round, no code: the Rooms page, the create-room dialog and the invite flow
(decisions of 047, K12, U3, U14, P2, P3, P6).
- Files (data/rooms, domain, features/rooms), routes (/rooms, /invite/:token), enabling
  Rooms in the menu.
- Invite flow: removing the token from the address bar once it is read; for a signed-out
  user, how the token is carried past sign-in/sign-up (where it is stored, for how long,
  whether it is deleted afterwards; compare localStorage/sessionStorage/URL from a
  security point of view); invalid link, room full, the 10-room limit, already a member.
- Realtime for the rooms list (my own membership rows: the list updates when I am removed
  or the room is deleted), following ADR-0040 and the DATABASE §6 rules.
- Tests: Vitest, two-user e2e (A creates a room, B joins by link; B clicks the link while
  signed out, signs in and joins; an invalid/regenerated link), preview e2e (CSP),
  mutation; 1280/1024 screenshots.
List the ambiguous points with options and your recommendation. Present the plan. Do not
commit.
