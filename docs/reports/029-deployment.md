# 029 — Deployment for the friend group (P1-14)

Date: 2026-12-02 · Prompt: [029-deployment.md](../prompts/029-deployment.md)

## 1. What was done (Claude Code)

- **Cloudflare Workers config** `wrangler.jsonc`: assets-only Worker `karamel-hub`, files from
  `./dist/`, SPA fallback (`not_found_handling: "single-page-application"`). Keys taken from
  Cloudflare's documentation (read 2026-12-02).
- **Wrangler 4.170.0** as a pinned dev dependency. npm did not run the postinstall script of
  its `workerd` dependency (npm's install-script approval); `npx wrangler deploy --dry-run`
  works without it (read 58 files from `dist/`, no account needed). `wrangler dev` was not
  tried.
- **`npm run deploy`** = build → bundle check with `--hosted` → `wrangler deploy`.
- **Build split** (the 500 kB hint): pages are lazy-loaded (`React.lazy`). Largest chunk now
  362 kB (Zod and shared code), main chunk 292 kB; no build warning (was 696 kB in one chunk).
- **SECURITY.md §3.4 frontend checks**, automated:
  - `src/security.test.ts` (Vitest): only `VITE_SUPABASE_URL` and
    `VITE_SUPABASE_PUBLISHABLE_KEY` in `src/` (K1, K2); `*.local` in `.gitignore` and empty
    values in `.env.example` (K3); no `dangerouslySetInnerHTML` (X1).
  - `tools/check-bundle.mjs` on `dist/`: no `sb_secret_…` key, no JWT (legacy keys), exactly
    one `sb_publishable_…` (K1, K4); with `--hosted` the `https://<ref>.supabase.co` URL and
    no local-stack URL. Added to CI after the build.
- **`docs/DEPLOYMENT.md`**: account, hosted values, deploy, Supabase URL configuration, smoke
  test, friends and closing sign-ups.
- `.gitignore`: `.wrangler/` (Wrangler's local cache).
- No migration; no database change.

## 2. Checks (2026-12-02)

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` | clean |
| `npm test` | 18 files, 194 tests, pass |
| `npm run test:e2e` (with lazy pages) | 15 passed |
| `npm run build` | no chunk-size warning |
| `npm run check:bundle` (local build) | passed |
| `npm run check:bundle -- --hosted` (local build) | **failed as intended**: no hosted URL, local URL present |
| Fake `sb_secret_…` / fake JWT file added to `dist/` | check failed as intended (files removed) |
| Build with a fake hosted URL and a fake publishable key, `--hosted` | passed |
| `npx wrangler deploy --dry-run` | read the assets, exited without deploying |

## 3. Not done — the user's steps (DEPLOYMENT.md)

- Cloudflare account, `wrangler login`, the first `npm run deploy`.
- `.env.production.local` with the hosted publishable key.
- Supabase **Site URL** and **Redirect URLs**.
- Smoke test on the deployed app (first hosted sign-up, a session, SPA reload).
- Friends' sign-ups, closing sign-ups and the "sign-up refused" check; SECURITY.md §3.4
  sign-up item stays open until then.
- Not verified: dashboard labels marked [not verified] in DEPLOYMENT.md; whether Cloudflare
  asks for a payment method (the documentation does not say); whether `wrangler deploy`
  prints the URL.

## 4. Contradiction found

ADR-0031 (consequence): a later friend can get "an account created by the user in the
dashboard". ADR-0033 (consequence): the dashboard's "Add user" cannot create a user, because
the sign-up trigger needs a username from the sign-up metadata. DEPLOYMENT.md §6 therefore
says: open sign-ups for a moment. Not changed in the ADRs; the user decides.
