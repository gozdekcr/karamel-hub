(c) is approved. Write ADR-0040: on the topic user:<uid>, only its owner has a Broadcast
select; there is no insert policy; the policy matches the topic exactly with
'user:' || auth.uid(). Make ADR-0040 Accepted, set ADR-0017 to "Partially superseded by
ADR-0040", update SECURITY T3. E1 result: T7 is an accepted limitation (R4 does not apply);
R5 (b) applies; rejected channels are closed at once with removeChannel. In pgTAP, test that
another user's user: topic and every kind of insert are refused. Then the migration, the
tests (RT1–RT8), Realtime in CI, the mutation check. Local only, Edit tool, do not commit,
present the report.
