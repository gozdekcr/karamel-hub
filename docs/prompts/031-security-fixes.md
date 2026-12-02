# 031 — Security fixes before deployment

Date: 2026-12-02

(Translated to English from the user's Turkish prompt.)

> Make the fixes from the security review now, before deployment:
> - F-5: password at least 8 characters (PASSWORD_MIN and the Zod schema); it will match the
>   setting in the Supabase dashboard. For the character requirement, handle in the code the
>   setting I will choose in the dashboard, and tell me what I should choose there.
> - F-7: security headers with public/_headers (CSP, frame-ancestors 'none', nosniff,
>   Referrer-Policy). The CSP allows the Supabase address (https and wss) and the
>   self-hosted fonts; test that the app does not break locally and in the build. Update
>   the P5-08 item accordingly.
> - F-2: accepted; add "whether an email is registered can be learned" to SECURITY.md as a
>   known limitation.
> - F-4: accepted; the UI does not show the raw error. Add a note to SECURITY.md.
> - F-8: add per-user row limits to P5-07.
> - Info items: add .dev.vars to .gitignore; the bundle check looks at all text files
>   (.txt, .svg, .json, .html, .js, .css); add the rule "extensions always in the
>   extensions schema" to DATABASE.md and CLAUDE.md.
> - SECURITY.md: mark the items in §3.1 that are verified by tests; add the password length
>   and "secure password change" items to §3.4.
> - Correct the sentence "an account is created from the dashboard" in ADR-0031 with a new
>   ADR: for a friend who joins later, sign-ups are opened for a short time.
> - Turn off Wrangler's usage data (telemetry).
> - Explain before important commands. Do not commit; present the report.
