Phase 3 is done. Let's plan Phase 4 (Karamel); do not write code.

- Read CLAUDE.md, CURRENT_STATE, ROADMAP (Phase 4), GAMIFICATION, DATABASE, SECURITY, UI_UX,
  docs/assets/README.md and the related ADRs (the coin ledger and rewards in SQL,
  ADR-0021/0024, etc.).
- Summarise the Phase 4 tasks in order: what each does, what it depends on, whether it
  needs a migration.
- Coin rules: floor(minutes / 2) per session; what happens to coins for manually added,
  edited and deleted sessions (the refund/correction task); retroactive coins for past
  sessions (backfill); ledger consistency, and the balance never being writable from the
  client.
- Shop and accessories: the catalog in the database, the 13 accessories and their prices,
  purchase (insufficient balance, buying the same item twice, a race between concurrent
  purchases), dressing and automatic placement (the eye-distance references), serving the
  images from public/art.
- Achievements: the 5 achievements, the exact condition of each, "Better together" using
  the P3-05 core, rewards granted only once (idempotency).
- Threat list: coin duplication (races, replays), reading someone else's balance/inventory,
  what a roommate can see (a visibility table: is Karamel's dressed look visible in the
  room?).
- List the points the documents have not decided, with options and your recommendation
  (K1, K2…); I will decide. A proposal for the first task.

Do not commit.
