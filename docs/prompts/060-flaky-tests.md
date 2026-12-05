# 060 — Flaky tests

Let's solve the flaky tests now; investigate all three:
1. toBeChecked: seen in P2-05 in home.spec and now in courses.spec (preview). Examine the
   task-marking flow: does the test check before the write finishes, or does the UI undo the
   optimistic update (it could be a real bug)? Reproduce it under load (8 workers,
   --repeat-each=10), find the cause, fix it; if it is a real UI bug, explain it.
2. The member-limit race failure in the integration tests and the "failed to load" error of
   roomRoles.test.ts: reproduce them concurrently with e2e or with 20 repeats. If the test is
   the cause, fix it; if a lock or function is the cause, first write a failing test, then
   fix it and explain.
3. Font test: fix it so that it waits for document.fonts.ready.
For each one, show the repeat counts before and after. Edit tool, do not commit, present a
short report.
