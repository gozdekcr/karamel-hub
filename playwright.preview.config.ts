import { defineConfig } from '@playwright/test'
import base from './playwright.config.ts'

// The e2e suite against a production build served by `vite preview` with the security
// headers of the deploy, the CSP included (task 031, SECURITY.md X4). Mode "e2e" loads
// .env.local (the local stack) and never .env.production.local (the hosted project), so the
// tests cannot reach the hosted project.
export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: 'http://localhost:4173' },
  webServer: {
    command: 'npx vite build --mode e2e && npx vite preview --mode e2e',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
