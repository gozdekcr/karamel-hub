(The first part closes task 046's decisions; the second part starts task 047.)

K17: yes, roommates can read only the active session. K18: yes, live shared time only from
the overlap of currently active sessions. 500 characters and your K15 interpretation are
approved. The Presence correction is accepted.
Make ADR-0038 and ADR-0039 Accepted; make ADR-0005 "Partially superseded by ADR-0039";
move OPEN_QUESTIONS #86/#87 to the answered ones, update the related documents.

Then the Phase 3 UI proposal, round 1 (no code, no packages):

- Based on UI_UX, the home mockup (docs/design/), the visibility table and the decisions in
  the 046 report, propose: the Rooms page, creating a room, the flow of joining by invite
  link (not signed in, room full, link revoked), the room page (members, online/studying,
  total and shared time, chat), room settings (limit, regenerate/revoke the link, remove a
  member, hand over ownership, leave), the "My rooms" card on Home.
- For each screen a text sketch, empty and error states; for every piece of information
  shown, its row in the visibility table; do not show information that is not in the table.
- Accessibility: announcing live status changes to screen readers without disturbing,
  keyboard in the chat, status marks that do not rely on colour.
- List the unclear points with options and your recommendation. Write it under
  docs/reports/ as Proposed. Do not commit.
