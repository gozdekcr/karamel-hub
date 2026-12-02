# 034 — P2-01 Daily minutes and streak (SQL)

Date: 2026-12-02

(Translated to English from the user's Turkish prompt.)

> Start P2-01: daily minutes and streak (SQL), following ADR-0036 and DATABASE §5.7/§7.
> - First a plan: which functions (private core + public wrapper), their inputs/outputs,
>   the migration name. Present the plan; write it once I approve.
> - pgTAP: every example in GAMIFICATION §4, a session that crosses midnight, a daylight
>   saving change, the weekly forgiven day, "not missed before today ends", private
>   EXECUTE revoked, another user's data not visible.
> - Really run the tests locally; also verify the pause_session item of SECURITY §3.3 with
>   this run.
> - Do not push the migration to the hosted project; I will do the hosted steps.
> - Explain briefly, in plain Turkish, how the functions work.
> - Explain before important commands. Do not commit; present the report.
