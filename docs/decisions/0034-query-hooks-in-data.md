# ADR-0034: Shared TanStack Query hooks live in `data/`

- **Status:** Accepted
- **Date:** 2026-12-02
- **Extends ADR-0029** (folder structure) and ADR-0002 (layers)

## Context

Features do not import each other (ADR-0029), and `shared/ui/` holds presentational
components without data access. Some server-state hooks are needed by more than one
feature: the live username availability check (sign-up and Settings, ADR-0033) and the
user's profile and settings (Settings and the Home greeting). Until task 028 each feature
kept its own copy. ADR-0029 has no folder for a shared hook that reads data.

## Decision

Decided by the user in task 028-v2:

- A **TanStack Query hook** (`useQuery`, a small React hook around it, e.g. a debounce) that
  more than one feature needs lives in **`data/`**, next to the query it wraps:
  `data/auth/useUsernameAvailability.ts`, `data/settings/useMySettings.ts`.
- `data/` still holds **no components** and imports nothing from `features/`, `shared/` or
  `app/` (unchanged lint rules). UI text stays in features (hooks return states or data,
  not text).
- A hook used by one feature only stays in that feature.

## Alternatives considered

- **A new `src/shared/hooks/` folder** with hooks that receive the data function as a
  parameter — one more folder and lint block for a few hooks.
- **Pure logic in `domain/`, thin hooks repeated per feature** — the repetition stays.

## Consequences

- Sign-up and Settings use one username check; Home and Settings share one cached query.
- `data/` now imports React and TanStack Query in these hook files; ARCHITECTURE.md §2 says
  so.

## Open points

- None.
