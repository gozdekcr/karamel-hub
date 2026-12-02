# 038 — P2-05 Home cards

Date: 2026-12-03

(Translated to English from the user's Turkish prompt.)

> Start P2-05: the Home cards (UI_UX §2.2, docs/design/home-mockup, ADR-0036).
> - First present a plan (files, where the cards sit in the grid, which P2-02/P2-04 pieces
>   are reused); write it once approved.
> - Cards: daily and weekly goal rings, the streak ring (progress toward 25 min today, a ✓
>   once passed; the number goes up when the session ends), the streak badge (current and
>   longest), the monthly calendar (4 tones, distinguishable without colour too), today's
>   tasks. Without a goal, a link to Settings instead of the ring.
> - K5: cards of phases not reached yet (My rooms, coins, achievements) are not shown; the
>   grid follows today's cards.
> - The live part as on Statistics, with the server_time() offset; at day_ends_at the data
>   is fetched again (the Statistics page included).
> - Small task: the ['courses'] query is gathered into one hook under data/courses
>   (ADR-0034).
> - Accessibility: rings to screen readers as text ("Daily goal: 45/90 min"), calendar days
>   labelled, 44px, contrast rules.
> - Tests: Vitest, e2e, preview e2e (CSP), mutation check. Propose in the plan a way to test
>   the day change.
> - Check it yourself with screenshots at 1280 and 1024 px.
> Edit tool, explain before important commands, a migration only locally if needed. Do not
> commit.
