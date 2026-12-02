# 036 — P2-03 Goals (v2)

Date: 2026-12-02 · Prompts: `036-goals.md` (plan), `036-goals-v2.md`

## 1. Files

| File | Change |
| --- | --- |
| `supabase/migrations/20261202161412_goal_bounds.sql` | Replaces the two goal checks (same names): daily NULL or 1–1440, weekly NULL or 1–10080. **Applied locally only** |
| `supabase/tests/goals_test.sql` | pgTAP, 13 tests: check definitions; 0, 1, upper bound, upper bound + 1, NULL for both goals as the owner; weekly below daily allowed |
| `src/domain/goals/goalTime.ts` (+ test) | `toMinutes`, `fromMinutes` (hours + 0–59 minutes) |
| `src/data/settings/settingsSchemas.ts` (+ test) | `DAILY_GOAL_MAX`, `WEEKLY_GOAL_MAX`, `goalFieldsSchema`, `goalsFormSchema`, `goalErrorCodes`; error codes `goalNotNumber`, `goalMinutesTooLarge`, `goalTooSmall`, `goalTooLarge`; goals in `mySettingsSchema` |
| `src/data/settings/settings.ts` | `getMySettings` reads the goals; `updateGoals` |
| `src/features/settings/useSettings.ts` | `goals` write |
| `src/features/settings/SettingsPage.tsx`, `.module.css` | Goals card: a fieldset per goal, Hours and Minutes `TextField`s, limit, error per goal, note, one save button |
| `src/locales/{tr,en}/settings.json` | `goals.*` and the four error texts |
| `e2e/settings.spec.ts` | Goals: refusals, save, DB check, reload, clear, reload |
| `docs/CURRENT_STATE.md`, `DATABASE.md` §1.1/§3, `UI_UX.md` §2.9, `ROADMAP.md` | P2-03 state and decisions of task 036-v2 |

## 2. Done / not done

Run locally:

- `npx supabase migration up` (local stack).
- `npm run test:db`: 8 files, 369 tests, PASS.
- `npm run test`: 26 files, 258 tests. `typecheck` and `lint` are clean.
- `npm run test:e2e`: 15 passed, 1 skipped (the CSP test runs only in preview).
- `npm run test:e2e:preview`: 16 passed, with no CSP violations. The fixture fails a test on any violation.

Mutation checks. Each one was caught, then reverted:

| Mutation | Caught by |
| --- | --- |
| Zod `DAILY_GOAL_MAX` 1440 → 1441 | 2 Vitest tests |
| `toMinutes` `hours * 60` → `hours * 61` | 7 Vitest tests |
| Migration daily bound 1440 → 1441, applied to the local DB | pgTAP tests 1 and 6 |

After the reverts:

- `cmp` against the backups showed no difference, and the SHA-256 sums match the values taken before the mutations.
- The original checks were applied to the local DB again.
- pgTAP and Vitest passed again.
- The backups were deleted.

Accessibility:

- The fields are labelled `TextField`s: 44 px high (`--target-min`) with the `#7A5E4B` border (rule 7).
- Each goal is a `fieldset` with a `legend`.
- The limit and the error are linked to both fields through `aria-describedby`, and the fields get `aria-invalid`.
- An error shows the pink icon with text in the text colour (rule 6).

Not done:

- No screenshot or manual visual check of the card was made. Only e2e and the unit tests were run.
- The migration is **not** on the hosted project. That is the user's step: `npm run db:backup`, then `npx supabase db push --remote --dry-run`, then `db push --remote`.
- Goal rings and goal progress are P2-04 and P2-05.

## 3. Contradictions / ambiguities

- The plan's example "0 h 90 min → 1 h 30 min" contradicted the 0–59 rule. It was removed in v2, and 90 minutes is now refused.
- Task 036-v2 allows a weekly goal below the daily one. There is no cross check in SQL or Zod; this is pinned in both Vitest and pgTAP.

## 4. Suggestions

- In the grid, the Goals card falls under Language/Timezone, so the layout may have uneven heights. A visual check is worth doing at P2-05 time.

Suggested commit message: `feat(settings): daily and weekly goals with upper bounds (P2-03)`
