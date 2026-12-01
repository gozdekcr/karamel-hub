# 020 — Sign-in and sign-up (P1-05) (v2)

Date: 2026-12-01 · Prompt: [`../prompts/020-sign-in-and-sign-up-v2.md`](../prompts/020-sign-in-and-sign-up-v2.md)
· Previous round: [`020-sign-in-and-sign-up.md`](020-sign-in-and-sign-up.md)

## 1. Files

- Changed:
  - `.github/workflows/ci.yml`: a "Database tests" step (`npm run test:db`) in the `e2e`
    job, after the stack starts and before Playwright; the header comment says so.
  - `docs/ROADMAP.md` P1-14:
    - What: split the bundle so no chunk is over Vite's 500 kB hint (656 kB in task 020;
      lazy-loaded pages).
    - Tests: no chunk-size warning; the deployed smoke test's sign-up is the first hosted
      sign-up of P1-05.
  - `docs/CURRENT_STATE.md`:
    - Header: P1-05 is done locally; the first hosted sign-up is part of P1-14.
    - CI line: pgTAP and Playwright run against the local stack.
- New: this report and its prompt.

## 2. Verification

- `npm run test:db` locally, with the e2e users from task 020 in the database: **92/92
  pass**. The pgTAP tests use their own fixed ids and usernames, inside a transaction that
  is rolled back.
- `ci.yml` parses as YAML.
- **Not run:** the CI job itself (it runs on GitHub after a push).

## 3. Decisions (user, task 020-v2)

- Trying the app against the hosted project waits for P1-14 (deployment); nothing was sent
  to the hosted project in P1-05.
