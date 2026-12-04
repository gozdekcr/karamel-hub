(The first part closes task 053; the second part starts task 054, the P3-05 plan round.)

I approve moving the subscription code to P3-06/P3-07; make it Accepted in the ROADMAP.
Then the P3-05 plan round, do not write code: room statistics (ADR-0039, K7, K8, K9, K17,
K18, the visibility table).
- SQL function(s): input (room, range), output (per-member daily/total minutes, shared time),
  splitting days in the viewer's timezone, only shared membership intervals, former members
  as "Former member" (no name), maximum range.
- The exact definition of "shared time" (two people, or at least two; pauses; midnight) and
  the calculation with small examples.
- The live part: in TS, per K18, only from the currently active sessions; with server time.
- The private core to be shared with the "Better together" achievement in Phase 4.
- pgTAP plan (four users + a former member, sessions outside the membership interval,
  midnight, daylight saving time) and mutation.
List the unclear points with options and your recommendation. Present the plan. Do not
commit.
