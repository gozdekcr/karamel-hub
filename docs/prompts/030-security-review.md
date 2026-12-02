# 030 — Security review before deployment

Date: 2026-12-02

(Translated to English from the user's Turkish prompt. Saved in task 031: the user asked
for a review only, without any change, so the prompt was not saved during the review.)

> Do a security review of the whole app before deployment. Only review; change nothing; do
> not commit.
>
> If possible, have this review done by a separate subagent that was not involved in
> writing the code, to evaluate your own code impartially.
>
> To check:
> 1. Database: is RLS on for every table; does every policy allow only the right person
>    the right operation; what can a signed-out user (anon) access (it should be only
>    is_username_available); do SECURITY DEFINER functions check auth.uid() and have a
>    fixed search_path; can a user read or change someone else's data.
> 2. Secrets: is there a secret key, password or token in the repo including the git
>    history, in the built bundle and in .env files; is .gitignore sufficient.
> 3. Frontend: XSS risk (dangerouslySetInnerHTML, handling of user input), input
>    validation, information leaks in error messages.
> 4. Sign-in system: session management, route protection, information leaks in the
>    sign-up flow.
> 5. Deployment: are there risks in wrangler.jsonc, the deploy command and CI.
> 6. The current state of the checklist in SECURITY.md.
>
> Report format: for each finding the severity (Critical / High / Medium / Low), where it
> is, why it is a risk, the suggested fix. If there is no finding, write what you checked
> and how.
>
> Can the app easily be taken over by outsiders?
