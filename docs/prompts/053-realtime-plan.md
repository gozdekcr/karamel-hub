(The first part closes task 052; the second part starts task 053, the P3-04 plan round.)

Add a one-line note at the top of the 047 report: "cannot_remove_creator → creator_protected
(task 052, Q4)". Do not touch the content.
Then the P3-04 plan round, do not write code: Realtime (ADRs, the decisions of 046 K14, K17,
K18, the visibility table, T7).
- Which changes are delivered by which path: Postgres Changes (which tables, how RLS is
  applied), Broadcast or Presence; private channels and realtime.messages policies (who can
  subscribe to which room channel, who can write).
- A test plan for whether the Presence key can be bound to auth.uid() (T7).
- Cutting the subscription of a removed/left member, and the "studying" status going away
  when a session ends (what is delivered when a row becomes unreadable).
- Turning on Realtime in CI (K14) and integration tests with supabase-js: an unauthorized
  subscription is refused, a stranger receives no message/session change, a removed member
  receives nothing afterwards.
- Supabase Free plan Realtime limits (concurrent connections, message quota) and whether
  they affect us; verify this from the docs, do not guess.
List the unclear points with options and your recommendation. Present the plan. Do not commit.
