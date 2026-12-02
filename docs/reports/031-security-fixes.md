# 031 — Security fixes before deployment

Date: 2026-12-02 · Prompt: [031-security-fixes.md](../prompts/031-security-fixes.md) ·
Review: [030-security-review.md](../prompts/030-security-review.md) (done by a separate
subagent, read-only; its findings F-1 … F-13 were reported in the conversation, not in a file)

## 1. What was done

| Review item | Fix |
| --- | --- |
| F-5 weak passwords | `PASSWORD_MIN = 8`; Zod also needs a letter a–z/A–Z and a digit (`passwordCharacters`, TR + EN). `weak_password` from Auth is mapped by its `reasons` (`length` / `characters`). Local `config.toml`: `minimum_password_length = 8`, `password_requirements = "letters_digits"` (checked on the restarted local stack: the Auth API answers `weak_password` with `reasons: ["characters"]` and `["length"]`). Dashboard: "Letters and digits", length 8 (DEPLOYMENT.md §4) |
| F-6 password change | `secure_password_change = true` locally; dashboard step in DEPLOYMENT.md §4 |
| F-7 security headers | `securityHeaders.ts` (Vite plugin) writes `dist/_headers`: CSP `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' <supabase> <supabase ws>; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`. `vite preview` sends the same headers. ROADMAP P5-08 updated |
| F-2 email enumeration | SECURITY.md S8 and §2.4 (accepted limitation) |
| F-4 raw sign-up errors | SECURITY.md §2.5 (accepted; the UI maps every error) |
| F-8 row limits | ROADMAP P5-07 and SECURITY.md S9 |
| F-10 `.dev.vars` | in `.gitignore` |
| F-11 bundle check | reads every file in `dist/` except binary types; checks `_headers`; with `--hosted` also the CSP's https and wss hosted URL. DEPLOYMENT.md: always `npm run deploy` |
| F-13 extensions | rule in DATABASE.md "Conventions" and CLAUDE.md (the existing migrations already use `with schema extensions`) |
| ADR-0031 contradiction | **ADR-0035** (Accepted): a later friend signs up in a short sign-up window; ADR-0031 status "partially superseded"; indexes and CURRENT_STATE updated |
| Wrangler telemetry | `"send_metrics": false` in `wrangler.jsonc` (the dry run no longer prints the telemetry note) |
| SECURITY.md §3.1 | two items marked [x] with the tests that back them; two left open with what is missing (search_path test covers only the timer functions; reward check is Phase 4) |
| SECURITY.md §3.4 | new items: hosted password rules, secure password change, headers on the deployed app (all the user's steps) |

**Deviation from the prompt:** the prompt said `public/_headers`. A fixed file cannot name the
right Supabase project for every build (local stack in the tests, hosted project in the
deploy), so the file is generated into `dist/_headers` from `VITE_SUPABASE_URL`. Cloudflare
receives the same file.

## 2. Tests and checks (2026-12-02, local stack)

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` | clean |
| `npm test` (password rules: 8 characters, letter + digit, Turkish letters alone refused; `weak_password` reasons) | 197 passed |
| `npm run test:db` | PASS |
| `npm run test:e2e` (dev server) | 15 passed (`csp.spec.ts` skipped there) |
| `npm run test:e2e:preview` (production build with the headers; new, also in CI) | 16 passed, `csp.spec.ts` included |
| `npm run build`, `npm run check:bundle` | pass |
| `npx wrangler deploy --dry-run` | reads the assets; no telemetry note |

`e2e/csp.spec.ts`: the three headers on `/` and on `/courses` (SPA fallback of `vite
preview`); sign-up, Karamel image, Nunito font, timer start/stop and Settings under the CSP;
no "Content Security Policy" console error.

**Mutation checks** (files restored from copies, `cmp`):
- CSP without the Supabase URL → `csp.spec.ts` failed on the header check; with that check
  also disabled it failed because the app could not reach Supabase.
- Bundle check: a fake `sb_secret_…` in a `.txt` file → failed; `_headers` removed → failed;
  a build with a fake hosted URL → `--hosted` passed and the CSP had the https and wss URL.

## 3. Not done / not verified

- Dashboard settings (password length and requirements, secure password change) and the
  header check on the deployed app: the user's steps; dashboard labels [not verified].
- Whether Cloudflare applies `_headers` to the SPA fallback response: not stated in its
  documentation; DEPLOYMENT.md §5 step 6 checks it after the first deploy.
- The `vite dev` server sends no CSP (its hot reload needs inline scripts); the CSP is
  tested on the production build only.
