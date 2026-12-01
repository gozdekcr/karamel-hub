# 021 — App shell (P1-06) (v2)

Date: 2026-12-01 · Prompt: [`../prompts/021-app-shell-v2.md`](../prompts/021-app-shell-v2.md)
· Previous round: [`021-app-shell.md`](021-app-shell.md)

## 1. Files

- New:
  - `src/shared/ui/contrast.ts`: the WCAG 2 contrast ratio (relative luminance).
  - `src/shared/ui/contrast.test.ts`: the colour-pair test.
- Changed:
  - `docs/design/README.md`: `home-mockup.png` is now a full-page screenshot
    (1440 × 1133 px).
  - `docs/UI_UX.md` §6: the screenshot is full-page; the contrast rules are tested in code.

## 2. Contrast test

The test reads the hex values from `src/shared/ui/tokens.css`, so a changed token is
checked too. Pairs (UI_UX.md §6.2):

- **Normal text, ≥ 4.5:1:**
  - text and text-muted on the five text surfaces (app, card, outer, inactive, light pink);
  - text-secondary on the same surfaces except inactive (rule 4);
  - links (`#7E4818`) on all five (rule 2);
  - the studying green text on all five;
  - `#FFF8F0` on `#8E5222`, `#7E4818` and the pink (rule 1).
- **Large text, ≥ 3:1:** the accent and the pink on all five surfaces (rule 3).
- **Graphics, ≥ 3:1:** the accent, the pink, the studying dot and the focus-ring colour on
  all five surfaces.
- **Forbidden pairs stay below their minimum** (the reason each rule exists):
  - `#FFF8F0` on the accent (rule 1);
  - the accent and the pink as normal text (rule 3);
  - text-secondary on inactive (rule 4);
  - caramel mid and light as graphics (rule 5).
- **Formula:** the test reproduces four ratios from the UI_UX.md table (10.79, 4.32,
  5.90, 4.28), plus 21:1 and 1:1.

## 3. Verification

- `npm test`: **115/115 pass** (65 in `contrast.test.ts`).
- Typecheck and lint pass.
- **Mutation check:** with `--color-accent-darker` set to `#c9813f` for one run, **11 tests
  failed** (link text below 4.5:1). The file was then restored from a copy and compared
  byte for byte (`cmp`).

## 4. Finding (not changed; needs a decision)

The text-field border (`--color-inactive` `#EAD8C3`) on the panel (`#FBF6EF`) is
**1.29:1**. WCAG 2.1 SC 1.4.11 asks 3:1 for the visual information that identifies a
form field. Here the border is that information, because the field background is the same
colour as the panel. This is not a §6.2 pair, so it is not in the test.

Possible fixes (none applied):

- the accent `#A8642A` as the border (4.32:1);
- `#7A5E4B` (5.53:1);
- the card colour as the field background, with the border kept.
