Phase 3 decisions:

- Accepted: K1 (20, default 10), K2 (refuse), K3 (10), K4 (no ranking), K5 (no), K6 (yes),
  K8 (the viewer's timezone), K10 (Phase 4), K12 (/invite/<token>, the token is removed
  from the address bar; ≥ 128 random bits, revocable), K13 (local only), K14 (turn on),
  K16 (this evening, before the Phase 3 migrations). Presence identity spoofing is an
  accepted limitation.
- K7 changed: SQL does not return clipped intervals; it returns per-member daily/total
  minutes and the shared time (consistent with ADR-0036, less data exposed). If a timeline
  visual is needed, it is discussed separately in the UI round.
- K9: Yes, with the same method as personal statistics: SQL only finished sessions, the
  live part in TS with the server time.
- K11: A database constraint for the message length now (e.g. 500 characters); the rate
  limit in P5-07.
- K15: Grant it, with conditions: the helpers take no user id and only return a boolean
  about auth.uid(); the granted functions are fixed by name in the test; written into
  SECURITY §3.1 as an exception.

Record the decisions in the 046 report (Accepted), in ROADMAP Phase 3 and in the related
documents. Write an ADR where needed (Proposed). No code, do not commit.
