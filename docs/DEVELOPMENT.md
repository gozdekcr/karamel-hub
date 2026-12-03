# Development

Local setup and the everyday commands. Moved here from the root README in task 040.
Deploying to the hosted project is in [DEPLOYMENT.md](DEPLOYMENT.md); how tasks are done is
in [WORKFLOW.md](WORKFLOW.md).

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

Visual references (the Home mockup) are in [design/](design/); the decided visual rules are
in [UI_UX.md](UI_UX.md) §6, and the colour and type values in code are in
[`src/shared/ui/tokens.css`](../src/shared/ui/tokens.css).
