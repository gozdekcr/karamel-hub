# 032 — CSP blocks eval (Zod JIT)

Date: 2026-12-02

(Translated to English from the user's Turkish prompt.)

> On the live app, Chrome DevTools → Issues shows this warning: "Content Security Policy of
> your site blocks the use of `eval` in JavaScript". The app works.
> - Find which package tries eval. It may be Zod 4's JIT attempt; if so, turn it off with
>   z.config({ jitless: true }) and explain what this changes.
> - Do not add 'unsafe-eval' to the CSP.
> - The preview e2e tests did not catch this, because the warning goes to Issues, not to
>   the console. Add a check to the tests that listens to the securitypolicyviolation event,
>   so that a future CSP violation fails a test.
> - Explain before important commands. Do not commit; present the report.
