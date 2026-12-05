// Runs the unit tests (Vitest) as CI's check job does: without the Supabase environment
// variables (task 065). Locally `.env.local` sets them, so a test that loads the real client
// (src/data/supabase.ts) passes here and fails in CI. Variables already in the environment take
// precedence over .env files, so emptying them hides `.env.local` from the run.
// Usage: npm run test:ci-env [-- vitest arguments]
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const vitest = fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url))
const env = { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' }
const result = spawnSync(process.execPath, [vitest, 'run', ...process.argv.slice(2)], { stdio: 'inherit', env })
process.exit(result.status ?? 1)
