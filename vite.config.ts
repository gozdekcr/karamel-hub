/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { securityHeadersPlugin } from './securityHeaders.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), securityHeadersPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  test: {
    // Unit tests live next to the files they test (ADR-0029); e2e/ is Playwright's.
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    // The integration suite needs the local stack: npm run test:integration (task 050).
    exclude: ['tests/integration/**'],
    environment: 'node',
  },
})
