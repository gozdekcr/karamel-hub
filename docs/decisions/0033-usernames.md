# ADR-0033: Usernames, separate from display names

- **Status:** Accepted (task 019; the details proposed in task 019 were accepted in task 019-v2)
- **Date:** 2026-12-01
- **Partially supersedes:** [ADR-0025](0025-study-goals.md) (`profiles` now holds the
  username too) and [ADR-0027](0027-security-baseline.md) item 3 (one function executable
  by `anon`)

## Context

ADR-0025 put only the display name in `profiles`, and sign-up was going to ask for the
display name (ROADMAP P1-05). Display names are free text and not unique, so two users can
look the same (SECURITY.md S5). While building P1-04 (task 019) the user decided to add a
unique username, separate from the display name. The sign-up form must tell the user when a
username is taken before they are signed in, but ADR-0027 item 3 lets `anon` execute no
function at all.

## Decision

User decisions (task 019):

1. **Sign-up asks for email, password and username.** Sign-in stays **email + password**
   only; the username is not a sign-in name.
2. **Username rules:** unique **without regard to case**; **3–20 characters**; only
   **`a-z`, `0-9`, `_` and `.`**; **no dot at the start or the end, no two dots in a row**
   (task 019-v2); some names are **reserved**. An invalid, reserved or taken username
   **rejects the sign-up**.
3. **Display name:** starts **equal to the username** and can be changed at any time;
   Turkish letters allowed; **at most 30 characters**.
4. **The username can be changed** in settings, under the same rules.
5. **Roommates can see the username** (with the display name). Both are in `profiles`,
   which holds only these two public fields (ADR-0025's "no private columns in
   `profiles`" still holds).
6. **The sign-up form checks availability live** ("this username is taken"). For that,
   **`public.is_username_available(text)` is the only function `anon` can execute**, an
   exception to ADR-0027 item 3. It returns only `true` or `false`.

How it is built (proposed in task 019, accepted in task 019-v2; P1-04):

- Usernames are **stored in lower case** (input is trimmed and lower-cased by the
  database), so case-insensitive uniqueness is a plain `UNIQUE` constraint. The format is a
  `CHECK`: `username ~ '^[a-z0-9_.]{3,20}$' and username !~ '(^\.|\.$|\.\.)'`.
- The display name is trimmed; 1–30 characters after trimming (#53).
- **Reserved names** are rows in `private.reserved_usernames`, loaded by the
  migration (data, not code): `admin`, `administrator`, `root`, `system`, `support`,
  `help`, `moderator`, `staff`, `official`, `team`, `security`, `karamel`, `karamelhub`,
  `karamel_hub`, `karamel.hub`, `null`, `undefined`, `anonymous`, `anon`, `user`, `users`,
  `everyone`, `api`, `auth`, `login`, `logout`, `signin`, `signup`, `account`, `settings`,
  `profile`, `room`, `rooms`, `invite`, `owner`, `creator`.
- **Creation at sign-up** (DATABASE.md left the mechanism to Phase 1; the user chose the
  trigger in task 019): a trigger on `auth.users` creates `profiles` and `user_settings`.
  The client sends `username`, `timezone` and `language` in `signUp`'s `options.data`.
  A missing or invalid timezone or language falls back to `UTC` / `tr`.
- `is_username_available` returns `false` for a taken, reserved or invalid name. The final
  check is still the database at sign-up and on change.

## Alternatives considered

- **Display name only (ADR-0025)** — two users can look the same in a room.
- **Username as the sign-in name** — needs a server step that maps the username to an
  email without leaking emails; not needed for friends.
- **No `anon` function; check only on submit** — the form would learn about a taken name
  only after sending. (Task 019 found that the local Auth server returns the database
  error code `23505` on a taken name, so a submit-time message is possible too; the live
  check gives earlier feedback.)
- **Username visible only to its owner** — roommates could not tell two equal display
  names apart.

## Consequences

- `anon` can learn whether a username exists (username enumeration, SECURITY.md S7). Low
  impact: usernames are not secret and are not sign-in names; Supabase's default per-IP
  limits apply. 🚀 Revisit with the other rate limits before the public launch.
- The P1-03 pgTAP check "no function executable by `anon`" has one named exception.
- P1-05 (sign-up form) asks for the username, checks it live and sends it, with timezone
  and language, as sign-up metadata. P1-13 (settings) adds username editing.
- Users cannot be created without a valid username, e.g. with the dashboard's "Add user"
  (no metadata). Tests create users with metadata.
- The first-login step "Choose display name" (UI_UX.md §3.1) stays, pre-filled with the
  username, so it can be left as is (#83, task 019-v2).
- A limit on how often the username can be changed is part of the Phase 5 abuse limits
  (ROADMAP.md P5-07); there is none before then.

## Open points

- None.
