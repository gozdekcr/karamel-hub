# 028 — Settings (P1-13), v2

Date: 2026-12-02 · Prompt: [028-settings-v2.md](../prompts/028-settings-v2.md)

## 1. What changed

- **Decisions recorded:** UI_UX.md §2.9 — three cards, language saved on click, the saved
  language before the browser's — now "Decided (tasks 028, 028-v2)".
- **Shared username check:** `useUsernameAvailability(raw, current?)` moved to
  `src/data/auth/useUsernameAvailability.ts`; the sign-up form and Settings both use it (the
  copies in `features/auth` and `features/settings` are gone). With `current` the user's own
  name is "current". Place chosen by the user: `data/` (new **ADR-0034**, Accepted;
  ARCHITECTURE.md §2 and the ADR indexes updated).
- **`useMySettings`** moved to `src/data/settings/useMySettings.ts` by the same rule: Home and
  Settings both read it.
- **Home greeting:** "Merhaba, <display name>!" / "Hello, <display name>!"; "Merhaba!" /
  "Hello!" until the profile is loaded. The old title key `home.title` was removed.
- **Screenshots:** `.screenshots/` at the repo root, git-ignored; the rule is in CLAUDE.md.
- No migration.

## 2. Tests and checks (2026-12-02, local stack)

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` | clean |
| `npm test` | 17 files, 191 tests, pass |
| `npm run test:e2e` | 15 passed |
| `npm run build` | builds (known chunk-size warning, P1-14) |

e2e changes: `auth.spec.ts` expects "Hello, <username>!" after sign-up and after a reload
(the display name starts as the username); `settings.spec.ts` ends on Home with "Hello,
Çağla Şimşek!". The sign-up availability messages are still checked by `auth.spec.ts`.

**Visual check:** `.screenshots/028-v2-home-greeting.png` (TR, "Merhaba, Çağla!"); the
temporary script was deleted; `git status` does not list the folder.

## 3. Not done

- pgTAP not run again (no database change).
- Screenshots from earlier tasks stay in the system temp folder; they were not moved.
