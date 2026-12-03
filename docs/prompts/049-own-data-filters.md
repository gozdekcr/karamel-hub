Good catch. Let's widen the scope: list every direct read under src/ of the tables whose RLS
was widened in P3-01 (profiles, sessions, session_pauses) and of the room tables (file,
line, whether there is a filter). Add an explicit user filter to every query that should
read the user's own data (e.g. hasAnySession, the greeting/profile read included). Write
Vitest tests for the fixes: with a fake Supabase client, check that the query contains the
user_id filter; with a mutation, show that the test fails when the filter is removed. Add
a rule to CLAUDE.md and DATABASE: "RLS is for security, not a filter; every query that
reads the user's own data carries an explicit user filter." Do not commit, present a short
report.
