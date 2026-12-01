# Karamel-hub

A study & productivity web app for studying alone or together. Track your study time with
a Pomodoro or free timer, manage courses and tasks, keep a streak, and join persistent
study rooms that anyone with the invite link can join. Studying earns coins and unlocks cats
you can collect and dress up.

**Status:** Phase 1 — Core. Sign-up, sign-in and the app layout exist; the timer and the
other features come next ([docs/ROADMAP.md](docs/ROADMAP.md)).

Start with [docs/README.md](docs/README.md). Visual references (the Home mockup) are in
[docs/design/](docs/design/); the decided visual rules are in
[docs/UI_UX.md](docs/UI_UX.md) §6, and the colour and type values in code are in
[`src/shared/ui/tokens.css`](src/shared/ui/tokens.css).

## Development

Requires Node.js 26 (ADR-0030).

```sh
npm install                       # install dependencies
npx playwright install chromium   # once: the browser for end-to-end tests
npm run db:start                  # local Supabase in Docker (Docker Desktop must run)
npx supabase status -o env        # API_URL and PUBLISHABLE_KEY for .env.local (see .env.example)
npm run dev                       # start the app at http://localhost:5173 (needs .env.local)
npm run typecheck                 # TypeScript
npm run lint                      # oxlint, including the import rules
npm test                          # Vitest unit tests
npm run test:e2e                  # Playwright end-to-end tests (needs db:start and .env.local)
npm run test:db                   # pgTAP database tests (needs db:start)
npm run db:stop                   # stop the local Supabase
npm run db:backup                 # dump the hosted data to backups/ before every db push (ADR-0030)
```

## License

The code is licensed under the [MIT License](LICENSE).

The images under [`public/art/`](public/art/) (formerly `docs/assets/`; specification in
[`docs/assets/README.md`](docs/assets/README.md)) are **not** covered by the MIT License.
Copyright (c) 2026 Gözde Kacar. All rights reserved. The images were generated with
Google Gemini.
