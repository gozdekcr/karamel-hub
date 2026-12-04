# 055 — P3-06 Rooms page, create room and invite flow

Status: done locally (task 055). The plan was presented in 055; S1–S7 were accepted in
055-v2. **No migration.**

## Decisions applied (055-v2)

| # | Decision |
| --- | --- |
| S1 (a) | A signed-out user lands on Sign in; sign-in and sign-up show a note while an invite is pending |
| S2 (a) | The smallest room page in P3-06 (name, member count, invite link card, members with role badges); P3-07 completes it |
| S3 (a) | Room cards: name, "N of M members", up to 4 members by name; online/studying with Presence in P3-09 |
| S4 (a) | Other members' changes on the list: on refocus and reload only |
| S5 (a) | Leaving: P3-08 (settings dialog) |
| S6 (a) | The pending invite is removed on every outcome |
| S7 (a) | The pending invite expires after 1 hour |

The client part of P3-05 moved to P3-07 (accepted in 055; ROADMAP).

## What was built

- **domain/rooms:**
  - `invite.ts`: token format (43 base64url characters) and the pending-invite record with
    its 1-hour expiry.
  - `roomList.ts`: name trimming and length as the database counts them (`btrim` spaces,
    `char_length` code points), ordering by name, the 4 member lines.
- **data/rooms:**
  - `rooms.ts`:
    - `listMyRooms`, with an explicit `user_id` filter and open memberships only;
    - members and display names in a second query (`room_memberships.user_id` references
      `auth.users`, not `profiles`);
    - `getRoom` (a malformed id reads as "not found");
    - `createRoom`, `getInviteRoom`, `joinRoom`.
  - `roomsSchemas.ts` (Zod), `useRooms.ts` (query keys under `['rooms']`).
  - `pendingInvite.ts`: session storage, tolerant of blocked storage. Cleared on sign-out
    (`data/auth/auth.ts`).
- **data/realtime:**
  - `useUserChannel.ts`: the private `user:<uid>` channel, opened in AppLayout.
    - INSERT and UPDATE bindings filtered by `user_id`; DELETE without a filter.
    - An event refetches the rooms queries; a closed membership also refreshes the session
      (R5 (b)).
    - Refetch after a reconnect; a refused channel is removed.
  - `membershipChanges.ts`: the pure decision `none` / `refetch` / `closed`.
- **features/rooms:** `RoomsPage`, `CreateRoomDialog`, `RoomPage`, `InviteLinkCard`
  (masked, Show, Copy, polite "Copied"), `InvitePage`; a new `rooms` i18n namespace (EN, TR).
- **app:**
  - Routes `/rooms`, `/rooms/:roomId`, `/invite` (signed in) and `/invite/:token` (outside
    the guards, `InviteLinkRoute`).
  - Rooms enabled in the menu.
  - `RequireGuest` sends a user with a pending invite to `/invite`.
  - `sessionContext.ts`: moved out of `auth.tsx` for fast refresh.
- **Errors:** `invalid_room_name`, `invalid_member_limit`, `room_limit_reached`,
  `invite_invalid` and `room_full` are user codes with EN and TR texts (report 047 §4).
- **auth:** the invite note on sign-in and sign-up.
- **Lint:** a block for `features/rooms` (ADR-0029).
- **Docs:**
  - UI_UX §2.5 and §3.2: what was built, the storage comparison, the 🚀 note on email
    confirmation;
  - DATABASE §6: the `user:<uid>` client channel;
  - SECURITY I4 → Covered;
  - ROADMAP and CURRENT_STATE.

## Tests (all local)

- **Vitest: 431/431.** New: `invite.test`, `roomList.test`, `pendingInvite.test`,
  `roomsSchemas.test` (including "every user code has an EN and TR text"),
  `membershipChanges.test`, and `listMyRooms` in `ownDataFilters.test`.
- **Playwright (dev): 26 passed, 1 skipped** (the CSP test runs only against the preview).
  New `e2e/roomsInvite.spec.ts` with 6 tests:
  1. A creates a room in the UI; the link is masked, Copy and Show give the same link; B
     joins; already a member goes straight to the room; A's list shows "2 of 10 members".
  2. Signed out:
     - the token leaves the address bar at once;
     - the history length stays 2, so the entry was replaced;
     - the token is in session storage and not in local storage;
     - after sign-in, the user joins;
     - a new person goes from sign-in to sign-up and still reaches the invite.
  3. A malformed token, an unknown token and a regenerated link all give the same message;
     the pending invite is removed; Cancel goes home and joins nothing.
  4. A full room; the 10-room limit in the create dialog and on an invite.
  5. Live: removal from a room removes its card without a reload.
  6. Live: deleting the room while its page is open shows one alert, with focus on the
     heading.
  - `e2e/session.ts` opens a browser already signed in with the user's API session, to stay
    under the local limit of 30 sign-ins per 5 minutes.
  - `shell.spec` was updated: Rooms is no longer "coming soon".
- **Preview with CSP:** the whole suite against the preview build, **27 passed** (the CSP
  test included), no CSP violations.
  - `csp.spec` also checks the headers on `/invite/<token>`.
  - It creates a room and waits for the private user channel to join under the CSP.
- **oxlint, `tsc -b`, build and `check:bundle`:** clean.
- **Unchanged and still passing:** pgTAP **873/873** and integration **16/16** (there is no
  SQL change).
- **Mutations: 24/24 killed.**
  - 16 unit-test mutations: token, expiry, cleanup, delete matching, name rules, ordering,
    limit, user filter, error codes.
  - 8 e2e mutations: replaced history entry, redirect after sign-up, cleanup after an error
    and after Cancel, masking, the live UPDATE and DELETE bindings, the room-full text.
  - At first the DELETE binding mutation survived. The test did removal and deletion one
    after the other, and the earlier step's refetch covered for the missing event. The live
    test was split into two independent tests that each wait for the channel to join; the
    mutation was then killed.
  - The harness now reports a Playwright grep that matches no test, instead of counting it
    as killed.
  - The files were restored and checked identical; the temporary scripts were deleted.
- **Screenshots:** `.screenshots/055/`, at 1280 and 1024 px. They show:
  - an empty list and a full one;
  - the create dialog, with and without an error;
  - the room page after creating;
  - the invite confirmation;
  - the invalid and full messages;
  - sign-in with the invite note.

  They showed that the accent card made the masked link and Copy hard to see, so the
  highlight became an accent ring on the usual card.

## Not done / not verified

- **Sign-out clearing the pending invite** is in the code but not tested.
- **The browser's global history** (for example `chrome://history`) may still list
  `/invite/<token>`. This is an assumption, not tested.
- **CI was not observed.** Nothing was pushed.
- **TR texts** were checked for key parity only (locales test), not on screen.

## Notes

- The TanStack cache is not cleared on sign-out. This was already true before this task. A
  second account in the same tab could briefly see the previous account's cached lists until
  they refetch.
- The DELETE binding receives the primary key of every deleted membership row (SECURITY
  §2.7). It counts toward the Realtime message quota; rooms are deleted rarely.

## Addendum — task 056: clearing on sign-out

- **What changed:** `src/app/auth.tsx`. When the session ends or switches to another user,
  `queryClient.clear()` runs before the new session is rendered, then
  `supabase.removeAllChannels()`.
- **New test:** `e2e/signOut.spec.ts`.
  1. A has a room, a finished session and a running session with A's course; A also has a
     pending invite.
  2. A goes through Home, Rooms and Statistics, then signs out. A's `user:<uid>` channel
     sends `phx_leave`, and the pending invite is removed.
  3. B signs in in the same tab and moves only through the app's links.
  4. A DOM watcher records any text containing A's username, room or course: none appears.
- **Mutations:**
  - Without `clear()`, the test fails: B saw A's name, course and room for a moment.
  - Without `clearPendingInvite()` in `signOut`, the test fails.
  - Without `removeAllChannels()`, the test still passes. This is equivalent with today's
    code: the layout's channel hook closes A's channel on sign-out and on a change of user.
    The call is a backstop for channels opened elsewhere (room channels, P3-07).
- **Checks:** Vitest 431/431; Playwright 27 passed, 1 skipped; preview 28 passed; lint and
  `tsc` clean.
- **Docs:** the message-quota note was added to the P3-07 row in ROADMAP, and the sign-out
  rule to DATABASE §6.
