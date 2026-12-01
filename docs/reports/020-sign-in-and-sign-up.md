# 020 — Sign-in and sign-up (P1-05)

Date: 2026-12-01 · Prompt: [`../prompts/020-sign-in-and-sign-up.md`](../prompts/020-sign-in-and-sign-up.md)

## 1. Files

- New:
  - `src/data/supabase.ts`, `src/data/env.d.ts`: the Supabase client (URL and publishable
    key from `.env.local`).
  - `src/data/auth/authSchemas.ts` (+ test): Zod schemas and error codes.
  - `src/data/auth/authErrors.ts` (+ test): Supabase Auth errors → error codes.
  - `src/data/auth/auth.ts`: `signUp`, `signIn`, `signOut`, `isUsernameAvailable`,
    `browserTimezone`.
  - `src/app/auth.tsx`: session provider and route guards (`RequireAuth`, `RequireGuest`).
  - `src/features/auth/`: `SignInPage`, `SignUpPage`, `LanguageSwitch`, `TextField`,
    `useUsernameAvailability`, `useErrorText`.
  - `src/locales/{en,tr}/auth.json`, `e2e/auth.spec.ts`.
- Changed: `src/app/App.tsx` (routes), `src/app/i18n.ts`, `src/app/i18next.d.ts`,
  `src/features/home/HomePage.tsx` (sign-out button), `src/locales/{en,tr}/common.json`,
  `e2e/smoke.spec.ts` (Home now needs sign-in), `.oxlintrc.json` (lint block for
  `features/auth`), `.github/workflows/ci.yml` (Playwright job), `package.json` and
  `package-lock.json` (supabase-js 2.120.0, Zod 4.6.7, exact versions), `.env.example`,
  `README.md`, `docs/CURRENT_STATE.md`, `docs/ARCHITECTURE.md` (§5), `docs/UI_UX.md` (§2.1).
- Moved: `src/app/language.ts` (+ test) → `src/domain/language/`. Features may not import
  `app/` (ADR-0029), and the sign-in page needs the language list. The file is pure
  TypeScript. `git mv` staged this rename in the index; nothing was committed.
- Local only, git-ignored: `.env.local` with the local stack's URL and publishable key.

## 2. How it works

**Sign-up.** The browser shows `/sign-up` with email, password and username.

1. **While the user types the username:** the form checks the format with Zod. When the
   format is valid and typing pauses for 400 ms, the browser calls
   `rpc('is_username_available')` without a session (ADR-0033) and shows "available" or
   "taken or reserved".
2. **On submit:** Zod checks every field. Then `supabase.auth.signUp` sends email and
   password, plus `username`, the browser's timezone and the UI language as metadata, to
   Supabase Auth.
3. **In the database:** Auth inserts into `auth.users`, and the trigger
   `on_auth_user_created` (P1-04) creates `profiles` and `user_settings`. If the username is
   invalid, reserved or taken, the database rejects the insert and no user is created.
4. **After success:** email confirmation is off (ADR-0027), so the response already holds a
   session. supabase-js stores it in `localStorage`, and the route guard sends the user to
   Home.

**Sign-in.** `/sign-in` with email and password; the username is not a sign-in name
(ADR-0033). `signInWithPassword` returns a session or an error.

**Session and route guard.** `AuthProvider` listens to `onAuthStateChange`. `RequireAuth`
sends a signed-out user from any app page to `/sign-in` and back to that page afterwards.
`RequireGuest` sends a signed-in user away from `/sign-in` and `/sign-up`. "Not found" is
open to everyone. supabase-js refreshes the 1-hour access token itself.

**Sign-out.** A button on Home for now (it moves into the menu in P1-06). `signOut` clears
the session and the guard shows `/sign-in`.

**Errors.** Raw server messages are never shown (UI_UX.md §5); codes map to `auth:errors.*`.
A database error during sign-up reaches supabase-js as HTTP 500 **without its code**
(supabase-js treats 500 as a retryable fetch error; checked in
`@supabase/auth-js/dist/module/lib/fetch.js`). The app then asks `is_username_available`
again: if the name is now taken, it shows "taken"; otherwise a general error.

## 3. What the Zod schemas check

- **Username:** trimmed and lower-cased like the database, so `Cagla` is checked as `cagla`;
  3–20 characters; only `a-z 0-9 _ .`; no dot at the start or end; no two dots in a row.
  Reserved and taken names are known only to the database.
- **Email:** trimmed; a valid email address.
- **Password at sign-up:** 6–72 characters. 6 is Supabase Auth's minimum
  (`minimum_password_length`); 72 is the most it accepts. Stricter rules come in Phase 5
  (P5-07).
- **Password at sign-in:** not empty.

## 4. Tests

| Run | Result |
| --- | --- |
| `npm run typecheck` | Passes |
| `npm run lint` | Passes (import rules include the new `features/auth` block) |
| `npm test` (Vitest) | **40/40 pass** (5 files) |
| `npm run test:e2e` (Playwright, local stack) | **11/11 pass**, first run |
| `npm run build` | Passes (warning: one chunk is 656 kB, over Vite's 500 kB hint). `sb_secret` appears in the bundle only as supabase-js's key-prefix check; no key value |
| Database after the e2e run | e2e users have `profiles` and `user_settings`, with timezone `Europe/Istanbul` and language `en` from the browser; no user is missing a profile |

**New tests.**

- Vitest `authSchemas.test.ts`: username cases (the same as the pgTAP test), trimming and
  lower-casing, first error per field, password limits, sign-in schema.
- Vitest `authErrors.test.ts`: Auth error → UI code, for sign-up and sign-in.
- Playwright `auth.spec.ts`:
  - sign up → Home → sign out → sign in → reload keeps the session → sign out → `/` leads
    to sign-in;
  - a signed-in user opening `/sign-in` or `/sign-up` goes Home;
  - a taken username, typed in upper case, is reported while typing and blocks the
    sign-up;
  - a reserved username is reported;
  - field errors appear before anything is sent;
  - a wrong password is refused;
  - the language can be switched before sign-in.
- `smoke.spec.ts`: updated, since `/` now shows the sign-in page when signed out.

**CI (`.github/workflows/ci.yml`).** A new `e2e` job: starts the local Supabase stack
(only the database, Auth, REST and the gateway), writes `.env.local` from
`supabase status -o env`, installs Chromium, runs Playwright. **Not run yet**: it runs on
GitHub after a push. The commands were checked locally, except `supabase start -x …`,
because the stack was already running.

## 5. NOT done or NOT verified

- **Nothing was tried on the hosted project.** No migration is needed, so no `db push`. A
  first real sign-up there is optional (steps in the chat report).
- The CI `e2e` job has not run yet.
- The HTTP 500 → re-check path (a name taken between the live check and the submit) is
  covered only by the unit test of the mapping, not end to end.
- No styling beyond the browser defaults (tokens and components in P1-06). The first-login
  steps after sign-up (P5-01) and invite links (Phase 3) are not part of P1-05.
- The local Auth rate limit (30 sign-ups and sign-ins per 5 minutes per IP) can fail the
  e2e run if it is repeated many times within 5 minutes (about 5 Auth requests per run).

## 6. Suggestions

- Run `npm run test:db` in the CI `e2e` job too; the stack is already running there.
- Split the 656 kB bundle (lazy-load pages) before deployment (P1-14).
