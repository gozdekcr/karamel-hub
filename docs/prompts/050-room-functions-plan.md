Add your lint rule suggestion to ROADMAP P5-11 as a note.
Then the P3-02 plan round, do not write code: room and invite functions (create room,
invite preview, join by link, regenerate the link, leave), according to the 046 threat list
and the decisions (K1–K3, K12, U3).
- Each function: input, output, permission, error codes (raise_api_error), order of checks.
- Races at the member limit and at the 10-rooms-per-user limit: which lock prevents them;
  how the concurrent-join test will be written.
- Token: generation (≥256 bits, gen_random_bytes), the old one invalid at once after
  regeneration; what the preview function shows a stranger (visibility table); a wrong
  token must not leak information.
- What happens when the creator leaves and when the last member leaves (ADR-0014,
  ADR-0026).
- Two-user e2e: including that a roommate's session does not appear in the user's own
  timer.
Present the plan. Do not commit.
