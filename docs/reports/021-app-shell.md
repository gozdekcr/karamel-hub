# 021 — App shell (P1-06)

Date: 2026-12-01 · Prompt: [`../prompts/021-app-shell.md`](../prompts/021-app-shell.md)

## 1. Decisions in this task (user, task 021)

- Where the mockup (`docs/design/`) and UI_UX.md §6 differ, **UI_UX.md wins**:
  - Nunito everywhere, no Fredoka;
  - links `#7E4818`;
  - `#8E5222` behind normal-size text.
- **Menu:** the 7 items of UI_UX.md §1, with the mockup's names (Courses and tasks, Karamel
  and shop).
- **Pages not built yet:** each has its own path and shows "This page is coming soon".

## 2. Files

- **Tokens and global rules:**
  - `src/shared/ui/tokens.css` (new): every colour, type size, weight, radius, spacing,
    focus and layout value, as CSS variables.
  - `src/app/global.css` (rewritten): base rules, focus ring, reduced motion,
    1024 px minimum width.
  - `src/app/main.tsx`: imports the tokens.
- **Shared components (`src/shared/ui/`, new):**
  - `Card` (`default` / `inner` / `accent`, optional title and action);
  - `Button` (`primary` / `secondary` / `ghost`, at least 44 px);
  - `Ring` (progress ring), with the helper `ringGeometry.ts` and its test;
  - `Page` (the `<main>` with the `<h1>`, a subtitle and an aside);
  - `ErrorIcon` (the pink error icon, contrast rule 6).
- **Layout (`src/app/layout/`, new):**
  - `AppLayout` (+ CSS module);
  - `MenuIcon` (the mockup's icons);
  - `menu.ts` (the 7 items and their paths);
  - `TimerStrip` (the slot; renders nothing until sessions exist).
- **Pages and routes:** `src/app/ComingSoonPage.tsx` (new). `src/app/App.tsx` puts every
  signed-in page inside the layout and adds the coming-soon routes.
- **Changed:**
  - `src/features/home/HomePage.tsx`: uses `Page` and `Card`; sign-out moved to the menu.
  - `src/features/auth/*`: sign-in and sign-up use a shared `AuthPage` frame, `Button` and
    styled fields. Errors show a pink icon with the text in the text colour. The language
    buttons are 44 px high.
- **Locales:** `src/locales/{en,tr}/{common,home}.json` (menu, brand, Karamel card,
  coming soon, Home placeholder).
- **Tests:** `e2e/shell.spec.ts` (new).
- **Docs:**
  - `docs/design/README.md` (new): what the files are and how they differ from the rules.
  - `README.md`, `docs/README.md`, `docs/UI_UX.md` (§1 menu names, §6 reference and
    tokens), `docs/ARCHITECTURE.md` (§5 tree), `docs/CURRENT_STATE.md` (header).
- **Removed:** `src/shared/ui/.gitkeep` (the folder now has files).

## 3. How it is built

**Colours and type.** The values of UI_UX.md §6.2–§6.4 live only in
`src/shared/ui/tokens.css`, e.g. `--color-accent-dark`, `--font-size-h1`, `--radius-card`
and `--target-min`. Components and CSS modules use the variables, never hex values.
`global.css` sets:

- the base font (Nunito) and colours;
- headings at weight 800;
- links in `#7E4818`;
- a visible focus ring on every control (§6.5);
- the "reduce motion" rule (§6.5);
- `min-width: 1024px` (§1).

**Layout.** `RequireAuth` → `AppLayout` → page. `AppLayout` follows the mockup:

- the outer background `#EFE3D3`, with the app area `#FBF6EF` inside (radius 32, at most
  1384 px wide);
- on the left, a **sticky menu** (260 px, card colour) with, from top to bottom: the brand,
  the **Karamel card** (`/art/cats/karamel.png`, "Dress up →" to `/karamel`), the 7
  `NavLink`s and **Sign out** at the bottom;
- the active item has `aria-current="page"`, a lighter background, bold text and an accent
  icon;
- on the right, the content column: the **timer-strip slot** (not on Home, #74), then the
  page.

On windows 820 px high or lower, spacing and the Karamel image shrink, so the whole menu
fits (checked at 1024 × 768).

**Auth pages.** One centred panel with the brand and a TR/EN switch (pill buttons), using
the same tokens and components.

## 4. Verification

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` | Pass |
| `npm test` (Vitest) | **50/50 pass**, including 10 new `ringGeometry` tests |
| `npm run test:e2e` (Playwright, local stack) | **12/12 pass**, including the new `shell.spec.ts` |
| `npm run build` | Passes |
| Visual check (screenshots at 1440 × 900 and 1024 × 768, Turkish UI) | Sign-in, sign-up with errors, Home, a coming-soon page with keyboard focus. The layout matches the mockup's frame, menu and Karamel card. After the 820 px fix, nothing in the menu is cut off at 1024 × 768 (menu overflow 0 px) |

`shell.spec.ts` checks:

- the 7 menu names, in order;
- `aria-current` on the current page;
- the Karamel image loads from `/art/cats/karamel.png`;
- a coming-soon page and the Karamel card link;
- at 1024 × 768: no horizontal scroll, and the menu fits with Sign out in view;
- sign-out from the menu.

## 5. NOT done or NOT verified

- **The Home cards of the mockup** (timer, goals, rooms, tasks, calendar, achievements,
  coin and streak pills) are not built; they belong to later tasks. Home shows a
  placeholder card.
- `Ring` and `Card variant="accent"` are not used on a page yet; `Ring` is covered by the
  helper's unit test only.
- No automated contrast check: the colours follow the ratios already calculated in UI_UX.md
  §6.2.
- Only Chromium was used (the Playwright project; desktop only).
- `docs/design/home-mockup.png` is only the Karamel card (295 × 313 px), not a screenshot
  of the whole page; the full design was read from the `.dc.html` source.

## 6. Suggestions

- A small automated contrast test over the token pairs that are used together.
