# 019 — Profiles and settings (P1-04) (v2)

Date: 2026-12-01

(Translated to English from the user's Turkish prompt.)

> - Your proposals in ADR-0033 are accepted: lower-case storage, the reserved list, the
>   UTC/tr fallbacks. Remove the "proposed" markers.
> - Dots: a username cannot start with a dot, cannot end with a dot, and cannot contain two
>   dots in a row. The migration has not gone to the hosted project yet, so fix it in the
>   same file; update both the trigger and is_username_available, and add tests.
> - #83: your proposal is accepted (the step stays, pre-filled with the username).
> - Username change limit: add it to the Phase 5 abuse limits task (P5-07).
> - When done, run the tests locally again and give the hosted push steps again. Do not
>   commit.
