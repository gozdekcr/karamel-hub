# 029 — Deployment for the friend group (P1-14), v2

Date: 2026-12-02

(Translated to English from the user's Turkish prompt. The deployed URL is left out on
purpose: it is shared with the friends only, ADR-0031.)

> The deployment is done: <the workers.dev URL>. My checks: sign-up, weak password refused,
> session, F5 on /courses, sign-out and sign-in, security headers on Home and on /courses,
> after the Zod fix no CSP warning in Console and Issues. Sign-ups are currently
> [closed / open]; the friends have not signed up yet; when they are ready, sign-ups will be
> opened for a short time per ADR-0035. Update CURRENT_STATE.md, SECURITY.md §3.4 and
> DEPLOYMENT.md accordingly, mark P1-14 as done, note the friends' sign-up as an open step.
> Do not commit.
>
> Answers to Claude's questions: sign-ups are **closed**; the dashboard password settings
> (minimum length 8, "Letters and digits", "Secure password change" on) are **all done**.
