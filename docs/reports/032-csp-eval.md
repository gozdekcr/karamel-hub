# 032 — CSP blocks eval (Zod JIT)

Date: 2026-12-02 · Prompt: [032-csp-eval.md](../prompts/032-csp-eval.md)

## 1. Cause

The deployed app reported "Content Security Policy of your site blocks the use of `eval`"
in Chrome DevTools → Issues. Source: **Zod 4**, `allowsEval` in
`node_modules/zod/v4/core/util.js` — a `new Function("")` probe whose error Zod catches; the
browser still reports the blocked attempt. In `dist/` it is the only `Function(…)`/`eval`
use (searched: one match, in the chunk with Zod). Zod's own comment says the same: "strict
CSPs report the caught `new Function` as a `securitypolicyviolation` even though the throw
is swallowed".

## 2. Fix

- `src/data/zodConfig.ts`: `z.config({ jitless: true })`, imported **first** in
  `src/app/main.tsx`. Zod reads the setting when an object schema is created, so it must run
  before any schema module.
- **What changes:** Zod no longer compiles a fast parser for object schemas with
  `new Function`; it always uses its normal parser. Results and error messages are the same;
  parsing large objects is somewhat slower, not noticeable for our small rows. Tests run
  without the setting (Node, no CSP), which does not change their results.
- The CSP is unchanged: no `'unsafe-eval'`.
- `e2e/fixtures.ts`: an automatic fixture listens to `securitypolicyviolation` on every
  page and fails the test if any was reported. All specs import `test`/`expect` from it.

## 3. Checks (2026-12-02, local stack)

| Check | Result |
| --- | --- |
| Without the `zodConfig` import, `smoke.spec.ts` on the preview build | **failed**: `directive: script-src`, `blockedURI: eval` (the deployed warning, reproduced). File restored (`cmp`) |
| `npm run lint`, `npm run typecheck` | clean |
| `npm test` | 197 passed |
| `npm run test:e2e` (dev, no CSP) | 15 passed |
| `npm run test:e2e:preview` (CSP, violation check in every test) | 16 passed |
| `npm run build`, `npm run check:bundle` | pass |

## 4. Not done

- The fix is not deployed; the user runs `npm run deploy` and checks DevTools → Issues
  (DEPLOYMENT.md §5 step 6).
