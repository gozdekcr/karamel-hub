# Deployment (friend-group stage)

Last updated: 2026-12-03 (task 045: the URL is public, the sign-up window is opened when needed; task 031: password settings, security headers; task 029, P1-14)

## Current state (2026-12-02, tasks 029-v2 and 029-v3, reported by the user)

| Item | State |
| --- | --- |
| First deploy | Done. The URL is **public** since task 045: https://karamel-hub.gozdekcr.workers.dev (README "Try it"). While sign-ups are closed, knowing the URL lets nobody create an account (ADR-0031) |
| Supabase password settings (§4) | Done: minimum 8, "Letters and digits", "Secure password change" on |
| Supabase URL configuration (§4b) | Done: Site URL and Redirect URL set to the deployed address (task 029-v3) |
| Smoke test (§5) | Done: sign-up, weak password refused, session, reload on `/courses`, sign-out and sign-in, security headers on `/` and `/courses`, no CSP entry in Console or Issues after task 032 |
| Sign-ups | **Closed** after the user's own sign-up. Checked (task 029-v3): a new sign-up in a private window was refused; the user's own sign-in still works |
| Sign-up window (when needed) | Not an open step since task 045: opened only when a friend wants to join (§6 step 5, ADR-0035): open sign-ups, the friend signs up, close, check again that a new sign-up is refused |

How the frontend goes to **Cloudflare Workers with static assets** (ADR-0030) with the
hosted Supabase project, and how sign-ups are closed after the friends have joined
(ADR-0031). The user does every step that needs an account; Claude Code never deploys.

Labels marked **[not verified]** come from Cloudflare's or Supabase's documentation (read
2026-12-02) or from earlier tasks and were not seen in the dashboard by Claude.

## What is in the repo

| Piece | What it does |
| --- | --- |
| `wrangler.jsonc` | Worker `karamel-hub`, assets-only (no script), files from `./dist/`, unknown paths get `index.html` (`not_found_handling: "single-page-application"`) |
| `wrangler` (dev dependency, pinned) | Cloudflare's CLI: `npx wrangler login`, `npx wrangler whoami`, `wrangler deploy` |
| `npm run deploy` | `npm run build` → `npm run check:bundle -- --hosted` → `wrangler deploy`; stops at the first failure. **Always deploy with this command**, never with `wrangler deploy` alone, which skips the checks |
| `securityHeaders.ts` | Writes `dist/_headers` at build time: CSP (only the app itself and the build's Supabase project over https and wss), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`; Cloudflare applies it and does not serve the file |
| `tools/check-bundle.mjs` | Every text file in `dist/`: no secret key (`sb_secret_…`), no legacy JWT key, exactly one publishable key, `_headers` present; with `--hosted` also the hosted URL in the code and in the CSP, and no local-stack URL (SECURITY.md §3.4) |
| `.env.production.local` (git-ignored, the user creates it) | The hosted project's URL and publishable key for the deploy build. Vite uses it for `vite build` (mode `production`) and not for `npm run dev`, so local development and tests stay on the local stack |

## 1. One-time: Cloudflare account (user)

1. Open <https://dash.cloudflare.com/sign-up>.
2. Enter **Email** and **Password**, then **Create Account**.
3. Open the verification email from Cloudflare and click its link.
4. **Payment:** the Workers Free plan is the default; the documentation does not mention a
   payment method for it. **If any screen asks for a card or a paid plan, stop and do not
   enter one.** Static-asset requests are free and unlimited on Workers Free.
5. **Workers subdomain:** in the dashboard open **Workers & Pages** **[not verified: the menu
   may be grouped under "Compute"]**. The account subdomain (`<subdomain>.workers.dev`) is
   shown next to **Your subdomain** and can be changed with **Change**. If the dashboard
   asks you to choose one, pick a name you are happy to share with friends (it is part of
   the app's URL; avoid your full name).

No Worker has to be created in the dashboard: the first `wrangler deploy` creates the Worker
`karamel-hub`.

## 2. One-time: hosted values for the build (user)

1. Supabase dashboard → project **karamel-hub** → **Project Settings** → **API Keys**
   **[not verified]** → copy the **publishable key** (`sb_publishable_…`). Never copy a
   **secret** key (`sb_secret_…`).
2. In the repo root create `.env.production.local`:

   ```
   VITE_SUPABASE_URL=https://hrkzjmtstuenwakiyntf.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
   ```

   The project ref `hrkzjmtstuenwakiyntf` is the linked project (`supabase/.temp/project-ref`).
   The file is git-ignored (`*.local`).

## 3. Deploy (user, each time)

1. Pending migrations first: `npm run db:backup`, then
   `npx supabase db push --remote --dry-run`, `npx supabase db push --remote` (WORKFLOW.md).
2. `npx wrangler login` — a browser window opens; sign in to Cloudflare and **Allow**.
   `npx wrangler whoami` shows the account. (Once per computer; the login is remembered.)
3. `npm run deploy`. The bundle check must say `Bundle check passed (… hosted build)`.
   The app is at `https://karamel-hub.<subdomain>.workers.dev` (format from the
   documentation; the dashboard lists it under the Worker **[not verified]**).

## 4. One-time: Supabase password settings (user, before the first hosted sign-up)

Supabase dashboard → project → **Authentication** → **Sign In / Providers** → **Email**
(where "Confirm email" was turned off in P1-03b) **[not verified: labels below]**:

1. **Minimum password length**: `8`.
2. **Password requirements**: **Letters and digits** (at least one letter a–z or A–Z and
   one digit). The sign-up form checks the same rule (`PASSWORD_MIN`, Zod) and the local
   stack has it in `config.toml` (`password_requirements = "letters_digits"`).
3. **Secure password change**: on.
4. **Save**.

Leaked-password protection needs the Pro plan; not used.

## 4b. One-time: Supabase URL configuration (user)

Supabase dashboard → project → **Authentication** → **URL Configuration**
(`https://supabase.com/dashboard/project/hrkzjmtstuenwakiyntf/auth/url-configuration`):

1. **Site URL**: `https://karamel-hub.<subdomain>.workers.dev` → **Save**.
2. **Redirect URLs** → **Add URL**: `https://karamel-hub.<subdomain>.workers.dev/**` →
   **Save**.

The app sends no emails now (email confirmation off, no password reset, ADR-0027), so these
values are not used yet; they replace the default `http://localhost:3000` so that any
future email link points to the app (Phase 5).

## 5. Smoke test on the deployed app (user)

1. Open the URL; the sign-in page appears in your browser's language.
2. **Sign up** with your own account (the first hosted sign-up, P1-05).
3. Start a **free** session, wait a minute, **Stop**: "Session saved".
4. Open `…/courses` directly and reload: the page loads (SPA fallback), not a 404.
5. Sign out, sign in again.
6. Security headers: open the browser's developer tools → **Network** → reload `/` and
   `/courses` → select the document request → **Response Headers** show
   `content-security-policy` (with `frame-ancestors 'none'` and the `…supabase.co` URL),
   `x-content-type-options: nosniff` and `referrer-policy: no-referrer`. **Console** and **Issues**
   show no "Content Security Policy" entry (Chrome reports some violations only under
   Issues, e.g. a blocked `eval`; task 032). (Whether Cloudflare also sends them on the SPA fallback
   for `/courses` is not stated in its documentation; this step checks it.)

## 6. Friends and closing sign-ups (user)

1. While sign-ups are open, anyone with the URL can sign up. The URL is public since task
   045, so keep a sign-up window as short as possible.
2. Each friend signs up with email, password and a username; no confirmation email.
3. When everyone is in: Supabase dashboard → **Authentication** → **Sign In / Providers** →
   **Allow new users to sign up** → off → **Save** (location found in P1-03b).
4. Check: in a private window open the URL → **Sign up** with a new email → the form says
   **"New sign-ups are closed"**. Existing users still sign in.
5. A friend who comes later (ADR-0035): turn **Allow new users to sign up** on, let them
   sign up, turn it off again and repeat step 4. Afterwards check in **Authentication** → **Users**
   that only the expected people signed up (the URL is public, task 045). The dashboard's **Add user** does not work:
   it sends no username, and the sign-up trigger refuses a user without one (ADR-0033).
