# 028 — Settings (P1-13)

Date: 2026-12-02 · Prompt: [028-settings.md](../prompts/028-settings.md)

## 1. What was built

- **Settings page** (`/settings`, `src/features/settings/`), replacing "coming soon":
  - **Profile:** username (sign-up rules, ADR-0033; live availability check; the user's
    own name counts as "current") and display name (1–30 characters after trimming, any
    letters; counter). One "Save profile"; only changed columns are sent.
  - **Language:** Türkçe / English, saved at once; the app switches when the database has
    it (`i18n.changeLanguage`).
  - **Timezone:** the browser's IANA names (`Intl.supportedValuesOf`) plus the saved one;
    "Save timezone"; the note that past days are re-evaluated (#56).
- **Saved language after sign-in** (`SavedLanguage.tsx`, mounted in the app layout): the
  language in `user_settings` replaces the browser's. It was saved at sign-up from the
  browser, so nothing changes for a user who never touches the setting.
- **Data layer** `src/data/settings/`: read profile + settings, updates, Zod schema for the
  display name, error mapping (23505 / reserved username → `usernameTaken`; unknown
  timezone → `timezoneInvalid`). **Domain** `src/domain/timezone/`: the picker's list.
- i18n namespace `settings` (TR + EN); username format errors reuse the `auth` texts.
- **No new table and no migration:** `profiles` and `user_settings`, their RLS policies
  ("self can read", "self can update") and column grants exist since P1-04.

## 2. Tests and checks (2026-12-02, local stack)

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` | clean |
| `npm test` (new `settingsSchemas.test.ts`, `timezone.test.ts`) | 17 files, 191 tests, pass |
| `npm run test:db` | 299 tests, PASS (unchanged database) |
| `npm run test:e2e` (new `settings.spec.ts`; `shell.spec.ts` now uses Statistics as the coming-soon page) | 15 passed |
| `npm run build` | builds; the known chunk-size warning (696 kB) stays for P1-14 |

`e2e/settings.spec.ts`: saved values shown; empty and 31-character display name and a
2-character username refused before sending; reserved `admin` reported while typing and
refused on save; new username (typed in capitals, stored lower-case) and `Çağla Şimşek`
(trimmed) stored (database checked); timezone `Asia/Tokyo` stored; language to Türkçe →
heading, menu and `<html lang>` switch, database has `tr`; after a reload the page stays
Turkish although the browser prefers English; back to English.

**Mutation check:** with `SavedLanguage`'s effect disabled, the e2e test failed at the
reload step; the file was restored from a copy (`cmp`).

**Visual check:** screenshots (TR, 1280 × 800 and 1024 × 768); not stored in the repo.

## 3. Not done / not verified

- Goals (P2-03). Not run in CI; Chromium only.
- A timezone that the browser lists but PostgreSQL does not know is refused with a
  message; no such name was found or tested.
