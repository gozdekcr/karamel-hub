# 062 — P3-09 plan round: "My rooms" card (no code)

P3-09 plan round, no code: the "My rooms" card on Home and live status on the Rooms list cards
(the decisions of 047, the Home mockup in docs/design/, P3-06 S3, the P3-07 Presence
infrastructure, K5).
- Card content: per room a "N/M online · K studying" summary and at most 3–4 member rows
  (status as text + shape); an "All" link; an empty state when there are no rooms (create a
  room / join with a link).
- Its place in the Home grid (as in the mockup) and its behaviour at 1024 px.
- Adding the same live summary to the cards on the Rooms page.
- Reusing the existing Presence and live queries without opening new queries or channels;
  the quota impact.
- Tests: Vitest, a two-user e2e (B starts studying → visible on A's Home), preview (CSP),
  mutation, 1280/1024 screenshots.
List the ambiguous points with options and your recommendation. Present the plan. Do not
commit. Edit tool.
