# 053 — P3-04 Realtime

Status: done locally (task 053).
- The plan was presented in 053; R1–R6 were accepted in 053-v2.
- Option (c) and ADR-0040 were accepted in 053-v3.
- Migration `20261203211848_realtime.sql` is **not pushed** to the hosted project; it goes
  after `room_roles` (K16).

## Experiments (local stack, Realtime v2.174.5, task 053-v2)

| # | Question | Result |
| --- | --- | --- |
| E1 | Can a policy tie the Presence key to `auth.uid()` (T7)? | **No.** At join, the policy sees only `topic` and `extension`; `payload` and `event` are empty. A member joined with another member's key and tracked it. T7 stays an accepted limitation; R4 is not applied. |
| E2 | Does the roommate learn that a session ended? | Without the grace window, **nothing is delivered**. With 1 minute, the update arrived in about 0.1 s. |
| E3 | Delete events | A stranger received the primary key of a deleted session. Accepted in SECURITY §2.7 (R3). |
| E4 | Private channels and Postgres Changes | Without a select policy, a private channel is refused. A channel carrying only Postgres Changes needs a Broadcast select on its topic; a room channel with Presence joins with Presence-only policies. This led to ADR-0040. |
| E5 | Removed member and a new token | Before the new token, the removed member kept receiving Presence. After `setAuth`, Realtime closed the channel ("no permission") and refused a rejoin. R5 (b) is applied. |

Found while writing the tests:
- A subscription to an **unpublished** table makes Realtime answer "Unable to subscribe to
  changes", and all Postgres Changes of that channel stop.
- A refused join answered after about 5 s.

Both are in DATABASE §6 as client rules.

## What was built

- **Publication:** exactly `sessions`, `session_pauses`, `room_messages` and
  `room_memberships`. Replica identity stays default.
- **`sessions` roommate policy:** `ended_at is null or ended_at > now() - interval '1 minute'`
  (R1 (a); note in ADR-0039 item 7). The pauses policy is unchanged.
- **`realtime.messages` policies:**
  - Presence select and insert on `room:<id>` for current members, through the new K15
    helper `private.is_room_topic_member()`. A malformed topic is false, never an error.
  - Broadcast select on `user:<uid>` only where the topic equals `'user:' || auth.uid()`
    (ADR-0040).
  - No other policy.
- **CI:** `supabase start` no longer excludes Realtime (K14). This was **not verified in CI**;
  nothing was pushed.
- **Docs:**
  - ADR-0040 (Accepted); ADR-0017 set to "Partially superseded by ADR-0040";
  - SECURITY: T3, T7, §2.3, §2.6, the new §2.7, and two checklist items ticked;
  - DATABASE §6: channels, policies and client rules;
  - ROADMAP, CURRENT_STATE, and the ADR index.

## Tests (all local)

- **pgTAP:** **825/825**. Changes:
  - New `realtime_test.sql` with 35 tests:
    - the publication, replica identity and the exact policy set;
    - Presence for a member, refused for an outsider and a former member;
    - Broadcast refused on the room topic; any other extension refused;
    - suffix, case, a malformed topic, a missing room and a missing topic;
    - the own `user:` topic;
    - another user's topic, and refusal of every insert there;
    - removal effective at the next check;
    - anon;
    - the shape of the grace policy.
  - `rooms_rls_test`: a session just ended is still readable, but not after 61 s.
  - K15 allow-lists in three files.
- **Integration** (`tests/integration/realtime.test.ts`):
  - RT1: a stranger is refused on the room topic and another user's topic.
  - RT2: Presence works between roommates.
  - RT3: session and pause changes reach the roommate, not a stranger.
  - RT4: chat reaches members only, not a stranger or a former member.
  - RT5: subscriptions to private tables are refused; a published one is accepted.
  - RT6: removal reaches the removed member; with a new token their channel closes, a rejoin
    is refused, and nothing arrives after.
  - RT7: the end of a session arrives.
  - RT8: documents the T7 limitation.
  - Suite: **16/16**.
- **Other checks:**
  - Vitest **373/373**;
  - oxlint and `tsc -b` clean;
  - Playwright **20 passed, 1 skipped** (the preview-only CSP test);
  - build and `check:bundle` pass.
- **SQL mutations:** **19/20 killed**. The survivor is equivalent: without the null check, a
  null topic is still refused because `is_room_member(null)` is false.
- **Live mutations:** **4/4 killed**, and the policies and publication were restored and
  checked identical.
  - no membership check: RT1, RT3, RT6;
  - any `user:` topic: RT1, RT6;
  - no grace window: RT7;
  - `courses` published: RT5.
- The first version of RT5 checked only that nothing arrived, and the `courses` mutation
  survived it. The reason was the unpublished-table rule above, which made it look as if
  nothing arrived. RT5 was rewritten.
- Experiment objects (probe function, trial policies) and users were deleted; temporary
  scripts were removed.

## Not done

- The `data/` subscriptions that update the query cache (ROADMAP P3-04 lists them).
  **Proposed:** build them with P3-06/P3-07; this waits for the user.
- Nothing was pushed to the hosted project, and the CI run itself was not observed.
