(The first part closes task 047's UI round 1 decisions; the second part starts task 048,
the P3-01 plan round.)

UI proposal decisions:

- U1 add; U2 dialog; U3 only make a new link (the old link stops working at once), no
  "turn off invites" for now; U4 yes; U5 ask for confirmation; U8 no new ADR: formatting
  with Intl in the saved timezone is display, not a day-boundary calculation; note this
  distinction in UI_UX; U12 the latest 50 + "Load older"; U14 masked.
- U6, U7, U9, U10, U11, U13, U15: your recommendations are accepted.

Update the 047 report with the Accepted decisions and record them in the related
documents.

Then the P3-01 plan round (do not write code): tables, constraints, RLS policies, helper
functions (with the K15 conditions), the session read policy according to K17, the
migration name and the pgTAP plan (four users: creator, member, outsider, former member).
Present the plan. Do not commit.
