Two small jobs:

1. Add a short "Try it" section to the README: https://karamel-hub.gozdekcr.workers.dev, and
   under it "Sign-ups are currently closed; the app is used by invitation." Update the
   "the address is not written in the repo" note in CURRENT_STATE and DEPLOYMENT: while
   sign-ups are closed the address can be public; the sign-up window (ADR-0035) is opened
   when needed. Take the friends' sign-up out of "open step" and make it "when needed".
2. Closing Phase 2:
   - pgTAP for the open items of SECURITY §3.1: every security definer function in the
     public and private schemas has an empty search_path; anon cannot access any table
     (and cannot execute any function except is_username_available). If the tests pass,
     tick the items. No migration.
   - ROADMAP and CURRENT_STATE: mark Phase 2 as "done locally; the P2-06 and P2-07
     migrations are waiting to be pushed to the cloud". A small task at the start of
     Phase 3: Supabase CLI 3.3.0 → the current version.

Edit tool, explain before important commands. Do not commit, present a short report.
