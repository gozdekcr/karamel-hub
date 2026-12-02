# 030 — Security review before deployment

Date: 2026-12-02 · Prompt: [030-security-review.md](../prompts/030-security-review.md) ·
Saved in round v2 ([030-security-review-v2.md](../prompts/030-security-review-v2.md)) ·
Fixes: [031-security-fixes.md](031-security-fixes.md)

## How the review was done

- At the user's request, the review was done by a **separate subagent**. It had no part in
  writing the code and started with no context from the conversation in which the code was
  written.
- **Read-only.** No repo file was changed. `npm run build` wrote only the git-ignored
  `dist/`.
- **Hosted project not touched.** No `--remote` command, no dump, no deploy.
- **SQL probes.** They ran on the local stack inside `begin … rollback`, impersonating
  `anon` and two users (alice, bob).
- **Sign-up probes.** Two probes against the local Auth API were built to fail. The number
  of `auth.users` rows was the same before and after (82 → 82).
- **State of the code.** The state at the end of task 029 (P1-14), before the fixes of
  task 031. The "Status after task 031" column says what changed since.

**Overall:** no Critical or High finding. Isolation between users held under every probe.
The remaining risks are open sign-ups and auth hardening.

## Findings

| # | Severity | Finding | Location | Risk | Recommended fix | Status after task 031 |
| --- | --- | --- | --- | --- | --- | --- |
| F-1 | Medium · verified (local) | Anyone can sign up, with no email confirmation, until sign-ups are closed | `supabase/config.toml` `enable_signup = true`, `enable_confirmations = false`; ADR-0031; SECURITY.md S4, S6 | The URL and the publishable key are in the public bundle, so `/auth/v1/signup` can be called directly. A stranger can create accounts, or register a friend's email first. Such an account sees only its own rows | Close sign-ups soon after the friends join and check it (DEPLOYMENT.md §6); confirm before Phase 3; email confirmation in Phase 5 | Open: the user's step (SECURITY.md §3.4) |
| F-2 | Low · verified (local) | Email enumeration through sign-up | Auth API: a registered email answers `422 user_already_exists` | Anyone can test whether an email has an account | Accept for the friend stage; document | Accepted: SECURITY.md S8, §2.4 |
| F-3 | Low · verified | Username enumeration through `is_username_available` | `public.is_username_available` (the only `anon` function) | Anyone learns whether a username exists; usernames are not sign-in names | Already accepted (S7, ADR-0033) | Unchanged (accepted) |
| F-4 | Low · verified (local) | The sign-up API returns raw database errors | Sign-up trigger → Auth API body, e.g. `23514 … profiles_username_format` with the would-be user id | Table and constraint names leak to direct API callers; no other user's data; the UI maps every error to a code | Accept, or a generic error in `handle_new_user` | Accepted: SECURITY.md §2.5 |
| F-5 | Low · suspected (hosted not seen) | Weak password policy | `config.toml` minimum 6, no requirements; `PASSWORD_MIN = 6` | Short passwords can be guessed online (slowed only by per-IP limits); the most practical takeover path | Hosted minimum ≥ 8 with character requirements; the same in the code | Fixed in code and locally (8 characters, letter + digit); hosted setting is the user's step |
| F-6 | Low · suspected | No re-authentication for a password change | `config.toml` `secure_password_change = false` | Someone with a stolen session can change the password and lock the owner out | Turn on "Secure password change" on the hosted project | Fixed locally; hosted setting is the user's step |
| F-7 | Low · verified (absence) | No browser security headers | No `_headers`; `wrangler.jsonc` assets-only (X4, then planned for P5-08) | With the session in localStorage, a future XSS would mean account takeover, and no CSP limits it. No `frame-ancestors` against clickjacking; no `Referrer-Policy` for later invite tokens | `_headers` with CSP (`'self'` + Supabase https/wss), `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy` | Fixed: `securityHeaders.ts` → `dist/_headers`; e2e on a production build with the headers |
| F-8 | Low · suspected | No per-user row limits | `courses`, `tasks`, session functions | A signed-up stranger could fill the free-plan database, which makes it read-only for everyone | Closing sign-ups mitigates; per-user caps later | Planned: ROADMAP P5-07, SECURITY.md S9 |
| F-9 | Info · verified | CI actions pinned to tags, not commit SHAs | `.github/workflows/ci.yml` | Minor: first-party actions, read-only permissions, `pull_request` (not `pull_request_target`), no secrets | Optionally pin to SHAs | Unchanged |
| F-10 | Info · verified | `.dev.vars` not ignored | `.gitignore` | Wrangler's local secrets file could be committed in the future | Add `.dev.vars*` | Fixed |
| F-11 | Info · verified | Gaps in the bundle check | `tools/check-bundle.mjs` read only `js/mjs/html/css/map/json`; `wrangler deploy` alone skips the check | A key in another text file would be missed | Scan every text file; always deploy with `npm run deploy` | Fixed: every non-binary file; `_headers` checked; DEPLOYMENT.md rule |
| F-12 | Info · verified | Plaintext hosted dumps on the local disk | `backups/` (git-ignored) | The dumps hold emails and password hashes | Disk encryption, a retention limit, never in a synced folder | Unchanged (the user's care) |
| F-13 | Info · verified (local) | `supabase_admin` default privileges in `public` | `pg_default_acl` | Objects that Supabase's role creates in `public` (e.g. an extension from the dashboard) get every privilege for `anon` and `authenticated`. Migrations run as `postgres` and are not affected | Always install extensions into `extensions` | Rule added: DATABASE.md "Conventions", CLAUDE.md |

## Checked, no finding

**Database**
- **RLS:** `relrowsecurity` is on for all 7 tables in `public`.
- **`private.reserved_usernames`:** RLS is off, but the table has no grants at all
  (`42501` for `authenticated`).
- **Policies (`pg_policies`):** all 16 are `TO authenticated` with
  `user_id = (select auth.uid())`. Every UPDATE policy has both `USING` and `WITH CHECK`.
  There are no `anon` policies.
- **Grants (`role_table_grants`, `column_privileges`):**
  - `anon`: nothing on any table.
  - `service_role`: no table grants.
  - `authenticated`: column-level INSERT/UPDATE only on the documented columns.
  - `user_id` is never updatable. There is no TRUNCATE or REFERENCES.
- **Functions (`pg_proc`):**
  - All 6 SECURITY DEFINER functions, and every other function, have `search_path=""`.
  - `anon` can execute only `is_username_available`.
  - The `authenticated` API is the 4 timer functions plus `server_time`.
  - No `private` function is executable by `authenticated`.
  - `postgres` objects in `public` grant nothing by default.
- **Cross-user probes (alice against bob, rolled back):**
  - **Reads:** 0 rows of bob's data, and only her own profile and settings row.
  - **Changes to bob's rows:** UPDATE/DELETE affected 0 rows. INSERT with bob's `user_id`,
    or `SET user_id`, gave `42501`.
  - **Linking:** linking bob's course or task failed on the composite foreign key
    (`23503`). `start_session` with bob's course or task gave `course_not_found` /
    `task_not_found`.
  - **Writes to protected tables:** direct writes to `sessions` and `session_pauses`, and
    reading `auth.users`, gave `42501`.
  - **Private helpers:** calling them gave `42501`.
  - **Usernames:** a reserved name or bob's name gave `23514` / `23505`.
- **Timer arguments:**
  - `end_session` with a future or very old time gives `invalid_end_time`.
  - Pomodoro `pause_session` at a wrong time gives `invalid_pause_time`.
  - `p_ended_at` can only shorten the caller's own session.
- **`anon` over REST** (publishable key):
  - Tables and the timer functions give `42501`.
  - The OpenAPI root lists only `/rpc/is_username_available`.
- **Triggers:** none reaches another user's rows. The username is read from the metadata
  only on insert.
- **Realtime:** the publication is empty.

**Test suites run by the reviewer**

| Command | Result |
| --- | --- |
| `npm run test:db` | 299 tests, PASS |
| `npm test` | 194 tests, pass |
| `npm run lint` | no findings |
| `npm run build` | succeeded |

**Secrets**
- **Git history:** `git grep` over every commit (`git rev-list --all`) and over unreachable
  blobs (`git fsck`). Patterns: `sb_secret_`, `service_role`, JWTs, database URLs with
  passwords, `sbp_` tokens, `SUPABASE_ACCESS_TOKEN`, `password=`. Matches appear only in
  documents and comments. The only password is the e2e test value.
- **`.env` files:** no `.env*` other than `.env.example` was ever committed, and
  `.env.example` has empty values.
- **`.env.local`:** ignored by `*.local`. It holds only the local stack's URL and
  publishable key.
- **`supabase/.temp/`:** ignored and never committed. It holds no password.
- **`backups/` and `.screenshots/`:** ignored.
- **Project ref:** appears in documents. It is not a secret, because it is in the bundle
  anyway.
- **`dist/`:**
  - No source maps.
  - No secret key, no JWT.
  - Exactly one publishable key. The `sb_publishable_` text in the supabase-js code is
    correctly ignored by the bundle check.

**Frontend**
- **XSS sinks:** no `dangerouslySetInnerHTML`, `innerHTML`, `eval` or `new Function`, and
  no `href`/`src` built from user data.
- **i18n:** it uses `escapeValue: false`, but every `t()` result is rendered by React as
  text or as an attribute, so it is escaped.
- **Redirect after sign-in:** it comes from router state, not from the URL, so it is not
  an open redirect.
- **Input limits:** the Zod limits match the database CHECKs.
- **Errors:** every error is mapped to an i18n code; no raw message is shown.

**Auth**
- **Route guards:** they are UX only. RLS and grants enforce access, as the probes show.
- **Session:** supabase-js keeps it in localStorage and refreshes it automatically.
- **Tokens (local config):** 1-hour access token, refresh-token rotation on.

**Deployment**
- **`wrangler.jsonc`:** assets-only, from `./dist/`, with the SPA fallback. It has no
  script, bindings or vars.
- **Deploy chain:** `npm run deploy` stops at the first failure.
- **CI:** `contents: read` only, no secrets, `pull_request` only.

## SECURITY.md §3.4 at review time

- **Bundle and keys** (K1–K4, X1): backed by `src/security.test.ts` and
  `tools/check-bundle.mjs`, in CI and in `npm run deploy`.
- **Hosted Realtime and Auth settings:** cannot be verified from the repo, because they are
  dashboard state. The Auth item did not cover password length or secure password change.
  Both items were added in task 031.
- **Sign-ups closed:** still open, correctly.
- **§3.1:** some items were tested but still marked open. They were corrected in task 031.

## Can outsiders easily take over the app?

**No, not easily** (friend-group stage).

- **Without an account:**
  - Nothing can be read or written in the database. Every table and function except
    `is_username_available` gives `42501` (verified).
  - Someone can learn whether a username or an email is registered.
  - Someone can guess passwords, slowed by the per-IP limits.
  - While sign-ups are open, someone can simply sign up (F-1).
- **Any signed-up user**, a stranger included:
  - No way was found to read or change another user's data.
  - Such a user can only waste resources (F-8) and take usernames or emails.
- **Taking over a friend's account needs one of these:**
  - their password: weak passwords were the main practical risk (F-5, fixed in code);
  - a stolen session: no XSS sink today, and a CSP since task 031 (F-7);
  - a leaked secret.
- **A leaked secret key (`sb_secret_…`):** none was found in git history or `dist/`. Through
  the Auth admin API it would be a full compromise of the users. The database password or a
  dashboard token would give full database access.
