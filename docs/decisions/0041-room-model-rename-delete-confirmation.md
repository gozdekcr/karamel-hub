# ADR-0041: Room model — renaming by owners, a confirmation before deleting

- **Status:** Accepted (approved by the user in task 058-v3)
- **Supersedes:** [ADR-0014](0014-room-model-creator-role.md). Note carried over: how
  removal prevents rejoining is deferred (OPEN_QUESTIONS #48).
- **Date:** 2026-12-05

## Context

ADR-0014 defined rooms with several owners and one creator-role holder. The room settings
panel (P3-08, plan round task 058) showed two gaps:

1. **Renaming.** A room has a required name (1–50 characters, trimmed by the database), but
   no function changes it, and ADR-0014's permission table has no such action.
2. **Deleting without confirmation.** ADR-0014 rejected a confirmation ("the creator-role
   holder decides freely"), and UI round 1 kept it (task 048, U6). Deleting removes the
   chat and the statistics for everyone, cannot be undone, and notifies nobody. Every other
   hard-to-undo action in the app asks first: removing a member and leaving (U5), deleting
   a session (P2-07).

The user chose renaming by owners (task 058-v2, Q1 (a)) and a simple confirmation before
deleting (Q2 (b)). Everything else in ADR-0014 stays the same and is restated here so this
ADR is complete on its own. One visibility detail decided in the same round (Q4 (a)) is
recorded in "Visibility".

## Decision

### Rooms and joining

- Rooms are **persistent** while they have members. A user can be a member of
  **several rooms**.
- Every room has a **name**, 1–50 characters after trimming. **Any owner can rename the
  room** (new in this ADR).
- **Joining:** an invite link with a secret, unguessable token (never the room id).
  Login is required before joining. Anyone with a valid link can join, as long as the room
  is not full (ADR-0012, ADR-0038).
- **Membership history:** each membership is an interval (`joined_at`, `left_at`). A user
  who leaves and rejoins has several intervals.
- **Leaving:** a former member's hours stay in the room's statistics; their name is not
  listed and they appear as "former member".

### Visibility

- **You see another user only if you share a room.**
- **A closed membership** (left or removed) stays readable by the room's members for
  **1 minute** after it closes, so their pages learn of it live (new in this ADR, task 058-v2
  Q4 (a); the same window as roommates' ended sessions, ADR-0039 note). The row holds only
  user id, room id and times; profile and sessions follow their own rules.

### Roles

- **Roles:** `owner` and `member`. A room can have **several owners**.
- **Creator role:** exactly one member of a room holds the creator role. The user who
  creates the room holds it first. The creator-role holder is always an owner.
- **Handing over the creator role:** the creator-role holder can hand the role to another
  member **at any time**, not only when leaving. The receiver gets all creator rights,
  including protection, and automatically becomes an owner if they were not one. The
  previous holder **stays an owner**; they can then step down to member if they want.
- **Granting the owner role:** any owner can make any member an owner (like a WhatsApp
  group admin).
- **Removing or demoting owners:** any owner can remove another owner from the room or take
  away their owner role — **except the creator-role holder**, whom nobody can remove or
  demote.
- **Owner actions** (any owner): rename the room, regenerate the link (the old link stops
  working immediately), remove members, remove or demote other owners (except the
  creator-role holder), change the member limit (ADR-0038), and make members owners.
  Removal must prevent rejoining with an old link (today: the link is regenerated on each
  removal, task 052 Q1; a ban record is deferred, #48).
- **Creator-only actions:** delete the room, and hand over the creator role.

### Leaving

- **Owners and members** (other than the creator-role holder) can leave freely.
- **The creator-role holder leaving:** when leaving, they **choose who receives the creator
  role** (the same hand-over as above).
- **Last person leaving:** a warning says the room will be deleted; if they continue, they
  leave and the room is **deleted**.
- **Empty rooms do not exist:** a room with no members is deleted automatically. A deleted
  room cannot be joined again with its old link.

### Deleting a room

- **Only the creator-role holder** can delete the room, at any time, even while other
  people are in it.
- **A confirmation is asked** (changed in this ADR): a dialog names the room and says that
  its chat and statistics are deleted for everyone; focus starts on **Cancel**. No typed
  confirmation.
- The room simply disappears. **No notification** is sent to anyone.

### Permissions

| Action | Member | Owner | Creator-role holder |
| --- | --- | --- | --- |
| See members, presence, study time and room statistics; use room chat | ✅ | ✅ | ✅ |
| Leave the room | ✅ | ✅ | ✅ ¹ |
| Rename the room | ❌ | ✅ | ✅ |
| Regenerate the invite link | ❌ | ✅ | ✅ |
| Remove a member | ❌ | ✅ | ✅ |
| Make a member an owner | ❌ | ✅ | ✅ |
| Remove another owner from the room | ❌ | ✅ ² | ✅ |
| Take away another owner's role | ❌ | ✅ ² | ✅ |
| Change the member limit (ADR-0038) | ❌ | ✅ | ✅ |
| Step down to member | — | ✅ | ✅ ³ |
| Hand over the creator role (at any time) | ❌ | ❌ | ✅ |
| Delete the room (with confirmation, no notification) | ❌ | ❌ | ✅ |

1. When leaving, the creator-role holder chooses who receives the role. If they are the
   last person, a warning is shown and the room is deleted.
2. Never the creator-role holder.
3. Only after handing over the creator role (the holder is always an owner).

Role rules are enforced in the database; the UI only hides what the viewer cannot do.

## Alternatives considered

- **Exactly one owner (ADR-0004)** — the owner is a single point of failure and cannot
  share moderation.
- **Only the creator can grant the owner role** — rejected; the user chose the WhatsApp
  admin model, where any admin can make others admin.
- **Owners cannot touch other owners** — rejected; the user chose the WhatsApp admin model.
- **No special protection for the creator** — rejected; the creator could be pushed out of
  their own room by an owner they promoted.
- **Any owner can delete the room** — rejected; deleting is a creator-only right.
- **Creator protection ends when the creator leaves** — replaced by handing over the
  creator role, so every room with members has a creator-role holder.
- **Keep empty rooms, joinable again by link** — rejected; anyone with an old link could
  take over the room. Empty rooms are deleted.
- **Notify members when a room is deleted** — rejected; the room simply disappears.
- **Hand over the creator role only when leaving** — rejected; it can be handed over at
  any time.
- **One-off rooms** — less meaningful long-term statistics.
- **Only the creator renames; or no renaming** (task 058 Q1 (b), (c)) — rejected; the name
  is shared information like a group's subject, and owners manage the room.
- **Deleting without confirmation** (ADR-0014, U6) — replaced; the loss is irreversible for
  everyone.
- **Typing the room name to delete; or an undo delay** (task 058 Q2 (c), (d)) — rejected;
  too heavy for a friend group, and a delay fails when the tab closes.
- **Learning of a removal by Broadcast or by Presence leave** (task 058 Q4 (b), (c)) —
  rejected; Broadcast is not used (ADR-0006), and Presence misses members who are offline.

## Consequences

- New database function `rename_room(p_room_id, p_name)`: owners only, errors
  `not_room_owner` and `invalid_room_name` (P3-08 migration `room_settings`).
- The read policy on `room_memberships` gains the 1-minute window; the room channel's
  existing UPDATE binding then delivers removals and leaves to the other members.
  SECURITY.md §2.8 is resolved.
- `rooms` is not in the Realtime publication: a new name reaches the other members on their
  next refetch (window focus or reload).
- ADR-0014 is `Superseded by ADR-0041`; UI_UX §2.6 (U6) and CURRENT_STATE are updated
  (task 058-v3). Report 047 is history and is not changed.
