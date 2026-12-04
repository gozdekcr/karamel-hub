The plan is approved.
- R1 (a): the roommate policy becomes `ended_at is null or ended_at > now() - interval '1 minute'`.
  Add a note to ADR-0039 item 7; verify with E2 that 1 minute is enough. Refetching when the
  window regains focus stays as a fallback.
- R2 (a); R3 (a) in SECURITY as an accepted limitation; R4 (a) if the experiment is
  positive; R5 (a), plus (b) if E5 is positive; R6 (a).
First run experiments E1–E5 locally and show the results briefly; if a result changes the
plan, ask me before coding. If not, continue: migration (local only), pgTAP, integration
RT1–RT8, Realtime on in CI, mutation check. Delete the temporary experiment objects. Edit
tool, explain before important commands. Do not commit, present the report.
