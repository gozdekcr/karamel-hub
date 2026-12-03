import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Integration tests against the local Supabase stack (ADR-0018, task 050): supabase-js
// clients, users from the Auth admin API, races fired at once. Not part of `npm test`.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/integration/**/*.test.ts'],
    environment: 'node',
    testTimeout: 120_000,
    hookTimeout: 120_000,
    // One file at a time: the files share the local sign-in limit.
    fileParallelism: false,
  },
})
