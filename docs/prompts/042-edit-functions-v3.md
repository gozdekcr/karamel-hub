# 042 — P2-06 Edit functions (v3)

Date: 2026-12-03

(Translated to English from the user's Turkish prompt.)

> B is approved, with one improvement: the trigger checks only when course_id or task_id
> changes (always on insert), so an old row whose task was moved later is not locked by an
> unrelated update. Test this with pgTAP too.
> The rule goes into DATABASE §3; no ADR needed. Add the task_course_mismatch code to
> DATABASE §5.1/§5.2; the UI translation comes in P2-07.
> Before the migration, check that the existing data follows the rule and report the result.
> Continue: migration, tests, mutation check, documents. Edit tool, local only, do not commit,
> present the report.
