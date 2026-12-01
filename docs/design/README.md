# Design references

Visual references for the UI. They show layout, sizes and the palette; they are **not**
the rules. Where they differ from [UI_UX.md](../UI_UX.md), UI_UX.md wins (task 021).

| File | What it is |
| --- | --- |
| `home-mockup.dc.html` | Source of the Home mockup (layout, sizes, colours, sample data). For reading only: it needs a design tool's runtime (`support.js`) and does not open in a browser. |
| `home-mockup.png` | A full-page screenshot of the same mockup (1440 × 1133 px; replaced by the user in task 021-v2). |

Known differences from the decided rules (task 021):

- The mockup uses **Fredoka** for headings; the app uses **Nunito** everywhere (UI_UX.md
  §6.3: Fredoka lacks ğ Ğ İ ş Ş).
- The mockup uses the accent `#A8642A` for links and behind normal-size text (timer card,
  buttons); the app uses `#7E4818` for links and `#8E5222` behind normal-size text
  (UI_UX.md §6.2, contrast rules 1–2).
- The mockup's menu has 6 items; the app has 7 (Achievements included, UI_UX.md §1), with
  the mockup's names.
- The mockup's Karamel image is a dressed sample; the app shows `public/art/cats/karamel.png`
  until dressing comes in Phase 4.
- The Home cards in the mockup (timer, goals, rooms, tasks, calendar, achievements) are
  built in their own tasks (ROADMAP.md).
