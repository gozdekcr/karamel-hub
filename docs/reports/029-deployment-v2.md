# 029 — Deployment for the friend group (P1-14), v2

Date: 2026-12-02 · Prompt: [029-deployment-v2.md](../prompts/029-deployment-v2.md)

## 1. State reported by the user

- First deploy done (`npm run deploy`), URL `https://karamel-hub.<account subdomain>.workers.dev`.
  The full URL is **not written in the repo**: it is shared with the friends only
  (ADR-0031), and the repo may be public, so it could be found during a sign-up window.
- Checked by the user on the deployed app:
  - sign-up;
  - a weak password refused;
  - a session;
  - reload on `/courses`;
  - sign-out and sign-in;
  - security headers on `/` and `/courses`;
  - no CSP entry in Console or Issues after task 032.
- Supabase dashboard: minimum password length 8, "Letters and digits", "Secure password
  change" on (answer to Claude's question; the weak-password refusal in the form alone would
  not show it, because Zod checks the same rule first).
- Sign-ups **closed** (the prompt had "[closed / open]"; the user answered "closed"). The
  friends have not signed up yet.

## 2. Documents updated

- `CURRENT_STATE.md`: **P1-14 done**; where the app runs; open step: the friends' sign-up
  window.
- `SECURITY.md` §3.4: hosted password rules, "Secure password change", and the headers on
  the deployed app ticked; the hosted bundle check noted as passed. The sign-up item stays
  open: sign-ups are closed now, but the item asks for the friends' window and the
  "sign-up refused" check, which were not reported yet.
- `DEPLOYMENT.md`: a "Current state" table at the top.

## 3. Not verified by Claude

- Everything above was reported by the user; Claude did not open the deployed app.
- The Supabase URL configuration (DEPLOYMENT.md §4b) was not reported. The app does not
  need it now (it sends no emails).
- The "a new sign-up is refused" check after closing was not reported.
