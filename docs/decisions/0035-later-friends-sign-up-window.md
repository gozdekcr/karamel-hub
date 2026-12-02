# ADR-0035: A friend who joins later signs up in a short sign-up window

- **Status:** Accepted
- **Date:** 2026-12-02
- **Partially supersedes ADR-0031** (its consequence about a friend who joins later)

## Context

ADR-0031 closes new sign-ups on the hosted project once the friends have signed up. Its
consequences say a friend who joins later needs "sign-ups opened for a short time, or an
account created by the user in the dashboard". The second way does not work: a user can
only be created with a valid username in the sign-up metadata, because the `auth.users`
trigger creates `profiles` from it and refuses a user without one (ADR-0033: "Users cannot
be created without a valid username, e.g. with the dashboard's 'Add user'"). The security
review before deployment (task 030) found the contradiction.

## Decision

Decided by the user in task 031:

- A friend who joins later signs up **through the app**, in a short window: the user turns
  "Allow new users to sign up" on, the friend signs up, the user turns it off again and
  checks that a new sign-up is refused (DEPLOYMENT.md §6).
- Accounts are **not** created in the Supabase dashboard.

## Alternatives considered

- **Dashboard "Add user"** — refused by the sign-up trigger (no username).
- **A database function that creates users with a username** — new privileged code for a
  rare case; Supabase Auth owns `auth.users`.

## Consequences

- While the window is open, anyone with the URL can sign up (as in ADR-0031's first
  window); keep it short.
- ADR-0031's decision is unchanged; only its consequence about later friends is replaced.

## Open points

- None.
