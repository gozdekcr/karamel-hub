import { test as base, expect } from '@playwright/test'

// Every e2e test fails on a Content Security Policy violation (task 032). Chrome reports some
// violations only in DevTools → Issues, not in the console — e.g. Zod's caught `new Function`
// probe — so the page's `securitypolicyviolation` event is listened to instead. It matters in
// the preview run (npm run test:e2e:preview), where the deploy's CSP is sent; the dev server
// sends no CSP, so nothing is reported there.

type CspViolation = { directive: string; blockedURI: string; sourceFile: string; line: number }

export const test = base.extend<{ cspViolations: CspViolation[] }>({
  cspViolations: [
    async ({ page }, use) => {
      const violations: CspViolation[] = []
      await page.exposeFunction('__reportCspViolation', (violation: CspViolation) => {
        violations.push(violation)
      })
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (event) => {
          const report = (window as unknown as { __reportCspViolation: (v: unknown) => void })
            .__reportCspViolation
          void report({
            directive: event.effectiveDirective,
            blockedURI: event.blockedURI,
            sourceFile: event.sourceFile,
            line: event.lineNumber,
          })
        })
      })
      await use(violations)
      expect(violations, 'Content Security Policy violations').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
export type { Page } from '@playwright/test'
