# 065 — Unit tests without the Supabase environment variables

In the check job of CI #38 Vitest failed: src/data/rooms/useRooms.test.ts → roomPage.ts →
src/data/supabase.ts "VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be set". It was
not seen locally because of .env.local.
- Fix the test so that it does not load the real client (vi.mock or fakeSupabase; the pattern
  of the other data tests). Do not solve it by adding environment variables to CI.
- Check whether any other test has the same problem by running npm test without the
  environment variables (as in CI).
- Add an npm script (e.g. test:ci-env) to verify unit tests this way from now on, and write it
  into the "definition of done" in CLAUDE.md.
Do not commit; present a short report.
