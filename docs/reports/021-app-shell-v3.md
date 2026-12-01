# 021 — App shell (P1-06) (v3)

Date: 2026-12-01 · Prompt: [`../prompts/021-app-shell-v3.md`](../prompts/021-app-shell-v3.md)
· Previous round: [`021-app-shell-v2.md`](021-app-shell-v2.md)

## 1. Files

- New: `docs/prompts/021-app-shell-v3.md`, this report.
- Changed:
  - `src/features/auth/TextField.module.css`: field border states.
  - `src/shared/ui/contrast.test.ts`: form-field border pairs.
  - `docs/UI_UX.md` §6.2: contrast rule 7 (form fields).
  - `docs/CURRENT_STATE.md`: "Visual direction" mentions the field-border rule.

## 2. What was done

The text-field border was `#EAD8C3` on `#FBF6EF` (1.29:1, below the 3:1 of WCAG 1.4.11).
The user chose the secondary brown `#7A5E4B` (5.53:1).

| State | Border | On `#FBF6EF` |
| --- | --- | --- |
| Resting | `#7A5E4B` (`--color-text-secondary`) | 5.53:1 |
| Hover | `#4A3426` (`--color-text`) | 10.79:1 |
| Focused | `#A8642A` (`--color-accent`) inside the `#7E4818` focus ring | 4.32:1 |
| Invalid | `#B5525E` (`--color-pink`), unchanged | 4.51:1 |

- The hover colour was `#E9B27A`, which would have been lighter than the new resting border;
  it is now the text colour (my choice, not asked for).
- Focus: the global `:focus-visible` ring (3 px `#7E4818`, 2 px gap) stays; the border inside
  it turns caramel. The resting brown and the ring colour are close in colour (both dark
  browns), so the difference comes from the caramel border plus the ring's double outline.
- Contrast test: the three border pairs (resting, hover, focused) on the app background
  must reach 3:1; the inactive colour as a field border is checked to stay below 3:1
  (rule 7).

## 3. Verification

- `npm test`: **119/119 pass** (4 new). Typecheck and lint pass.
- **Screenshot** of the sign-in form (temporary Playwright test, removed afterwards): the
  focused field shows the caramel border inside the dark ring; the resting field shows a
  single brown border.
- Not run: the full e2e suite (the change is CSS only).
