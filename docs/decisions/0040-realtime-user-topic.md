# ADR-0040: Realtime — a private per-user topic for Postgres Changes

- **Status:** Accepted (chosen by the user in task 053-v3, option (c))
- **Partially supersedes:** [ADR-0017](0017-realtime-private-channels.md) (its "policies only
  for Presence in rooms" scope; private channels, public access off and the room Presence
  policies are unchanged)
- **Date:** 2026-12-04

## Context

P3-04 delivers roommates' session changes through Postgres Changes. Sessions have no
`room_id` (ADR-0003), so one unfiltered subscription on `sessions` and `session_pauses` is
enough: RLS sends each change only to readers allowed by the roommate policy (ADR-0039).

Public channel access is off (ADR-0017), so every channel is private. Experiment E4 on the
local stack (task 053-v2, Realtime v2.174.5) showed:

- When a private channel joins, Realtime checks a **select** on `realtime.messages` for its
  topic. It checks `extension = 'presence'` for a channel with Presence, and
  `extension = 'broadcast'` for any channel.
- A channel that carries **only** Postgres Changes is refused unless a Broadcast select is
  allowed on its topic.
- A room channel with Presence joins with a Presence-only policy, also when it carries
  Postgres Changes.

Other options were (a) to ride the session subscription on one of the user's room channels,
moving it when that room is left, and (b) to subscribe on every room channel, which delivers
each change once per room.

## Decision

1. Each user has one private topic, **`user:<their uid>`**. It carries their Postgres Changes
   subscriptions that are not bound to a room: `sessions` and `session_pauses`.
2. **The only Broadcast policy:** a `select` (receive) policy on `realtime.messages` where
   `extension = 'broadcast'` and `realtime.topic() = 'user:' || auth.uid()`. It is an exact
   string match, so no prefix or pattern can widen it.
3. **No insert policy for Broadcast**, on any topic. No client can send to a `user:` topic or
   a room topic. ADR-0006 "Broadcast is not used" still holds: nothing is broadcast.
4. Room topics are unchanged (ADR-0017): `room:<id>`, with Presence select and insert for
   current members.
5. **A refused channel is closed at once** with `removeChannel`, never left retrying on the
   socket (task 053-v3). In experiment E2, retries on the same socket coincided with lost
   events **[cause not proven]**.

## Alternatives considered

- **(a) Sessions on one room channel** — no policy change, but the client must move the
  subscription when that room is left.
- **(b) Sessions on every room channel** — the simplest client, but each change is delivered
  and billed up to ten times (ADR-0038).

## Consequences

- One stable subscription per user, independent of rooms.
- Receiving Broadcast on one's own topic is allowed, but nobody can send there; only a
  server-side function could. Since this is not used, nothing arrives.
- SECURITY T3 now reads "no Broadcast insert policy; Broadcast select only on the caller's
  own `user:` topic". pgTAP checks that another user's `user:` topic and every insert other
  than Presence on one's own room are refused.
