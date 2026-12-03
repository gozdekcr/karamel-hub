# 043 — CI build without Supabase URL

Date: 2026-12-03

(Translated to English from the user's Turkish prompt.)

> The CI "check" job has failed at the Build step since P1-14: "[plugin
> karamel-security-headers] VITE_SUPABASE_URL is not set: cannot write the CSP". The e2e job
> is green.
> - Give the build in the check job non-secret, clearly fake/local values (e.g.
>   VITE_SUPABASE_URL=http://127.0.0.1:54321 and the local Supabase's public default
>   publishable key, or a clearly fake value). Do not add the real cloud URL or key; no GitHub
>   secret should be needed.
> - Keep the plugin's error when the URL is missing (it prevents an accidental deploy without
>   a URL).
> - The bundle check must still work meaningfully with these fake values; make sure it does
>   not flag the fake value itself as a "leak".
> - Locally, run the build without the environment variables, as in CI, to reproduce the
>   error, then show that it passes with the fix.
> - Add a note to DEPLOYMENT.md or WORKFLOW.md: after every push, check that Actions is green.
> Do not commit; give a short report.
