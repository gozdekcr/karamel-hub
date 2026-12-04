# 056 — Clear the cache on sign-out

Let us do your cache suggestion now: on sign-out (and when the session switches to another
user) the TanStack Query cache is cleared completely, and the Realtime channels are closed.
e2e: A signs out, B signs in in the same tab, and A's room, session and statistics data is
never visible at any moment. Also test that the pending invite is removed on sign-out. Show
with a mutation that the test fails when the clearing is removed. Add the message-quota note
to P3-07. Do not commit, present a short report.
