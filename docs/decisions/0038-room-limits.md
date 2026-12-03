# ADR-0038: Room limits — member-limit bounds, lowering the limit, rooms per user

- **Status:** Accepted (choices made by the user in task 046-v2; accepted in task 047)
- **Date:** 2026-12-03

## Context

ADR-0012 lets the creator choose a room's member limit and owners change it, checked in the
database, but leaves its upper bound (OPEN_QUESTIONS #13) and lowering it below the member
count (#14) open. ADR-0006, ADR-0014 and ADR-0017 leave the number of rooms per user open
(#15): each room is one private Presence channel, and the free plan allows 100 channels per
connection (ADR-0017). SECURITY.md S3 lists room and join spam as open until these exist.

## Decision

Decided by the user in task 046-v2 (Phase 3 plan, K1–K3):

1. **Member limit: 1–20**, default **10** in the Create room form. The database refuses
   other values (`CHECK`) and the form checks the same range.
2. **Lowering the limit below the current member count is refused** with the code
   `member_limit_below_count`. A room therefore never has more members than its limit.
3. **A user can have at most 10 open memberships** (rooms created and joined together).
   `create_room` and `join_room` refuse an 11th with `room_limit_reached`, checked under a
   per-user lock so two calls at once cannot both pass.

## Alternatives considered

- **Upper bound 10 or 50, or none** — 10 is tight for a class group; 50 or none lets a
  leaked link fill a room and multiplies Presence traffic for no friend-group need.
- **Allow lowering below the count and only block new joins** — breaks the rule "a room
  never exceeds its limit" and makes the limit harder to explain.
- **20 rooms per user, or no limit until Phase 5** — no need among friends; 10 keeps far
  below the 100-channel ceiling.

## Consequences

- DATABASE.md: `rooms.member_limit` `CHECK (member_limit between 1 and 20)`;
  `set_member_limit` and `join_room`/`create_room` get the new codes (§5.5).
- The settings panel can show the lowest allowed value (the current member count).
- SECURITY.md S3 becomes covered for friends.
- OPEN_QUESTIONS #13, #14 and #15 are answered here.

## Open points

- None. The values can be revisited before the public launch (Phase 5).
