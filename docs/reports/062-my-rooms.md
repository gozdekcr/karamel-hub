# 062 — Home "My rooms" and live Rooms page cards (P3-09)

Prompts: `docs/prompts/062-my-rooms-card-plan.md` (plan), `-v2` (decisions Q1–Q9, coding).

## Decisions

| # | Question | Decision |
| --- | --- | --- |
| Q1 | Place in the Home grid | (c) a full-width third row, rooms side by side; the calendar keeps two columns (task 038-v2) |
| Q2 | Home member lines | (a) only others studying or online, at most 3, "+N more"; none → "Nobody online right now" |
| Q3 | The viewer | (a) in the counts (as the room page), never in Home's lines or the activity order |
| Q4 | Rooms page cards | (a) the same line component with durations; every member, offline ones included; the viewer as "(you)" |
| Q5 | Before Presence sync / dropped connection | (a) the online part is hidden until sync; a dropped channel keeps the last state with one note |
| Q6 | Sessions query | (a) one query for all roommates, under `LIVE_KEY`, shared by Home and Rooms |
| Q7 | Create room on Home | (a) the same dialog, then the new room page |
| Q8 | More than three rooms | (a) "All rooms" in the header and "+N more rooms" under the blocks |
| Q9 | Activity order | (a) someone else studying, then someone else online, then the rest; each by name |

## What was built

- `domain/rooms/homeRooms.ts`: `roomActivity`, `homeRooms`, `homeLines`, `roomCardLines`,
  `statusKnown`. `memberLines` of `roomList.ts` was replaced by `roomCardLines` and removed.
- `data/realtime/roomChannels.ts`: `useRoomsLive(roomIds)` reads the existing Presence store
  (a version counter tells React when it changed); no channel is opened.
- `data/rooms/useRooms.ts`: `useMyRoomsLiveSessions` and `myRoomsLiveKey` under `LIVE_KEY`.
- `features/rooms`: `useLiveRooms` (shared view model), `RoomLiveLines` and `RoomLiveSummary`,
  `RoomLive.module.css`, `MyRoomsCard`; the Rooms page cards use them.
- Home gets the card from the router as `roomsCard` (features do not import each other,
  ADR-0029); it is lazy-loaded with Home, under the same Suspense.
- EN/TR texts (`rooms.home.*`, `rooms.live.*`).
- Docs: UI_UX §2.2 (grid, My rooms) and §2.5, DATABASE §6 (cost), ROADMAP, CURRENT_STATE.

No migration, no ADR.

## Quota

No new channel, binding or Presence: the room channels are already open for the whole app
(P3-07). One more `sessions` read per roommate session event while Home or the Rooms page is
open (one query for all rooms, not one per room). Realtime messages are unchanged.

## Tests (local stack, 2026-12-05)

- Vitest **552/552** (new `homeRooms.test.ts` 12 tests, `useRooms.test.ts` 2 tests; the
  `memberLines` tests removed with it). oxlint and `tsc -b` clean.
- New `e2e/myRooms.spec.ts` (3 tests): two users live on Home and Rooms (start, pause, end,
  Presence on and off, no reload); order, three rooms, three lines, "+N"; the empty state and
  Create room. Three repeats: 9/9.
- `e2e/home.spec.ts`: the K5 check that My rooms is absent now checks its empty state.
- Playwright dev **41 passed, 1 skipped** (4 workers); preview with CSP **42/42**;
  `check:bundle` passed (68 files). pgTAP and integration not rerun: no database change.

### Mutation testing

A temporary harness (deleted): each mutant replaced one unique text, ran its tests, restored
the file and checked its hash; afterwards no mutated text was left and `git status` was
unchanged.

- Unit **11/11** killed (limits, the viewer in activity and lines, paused as studying, the
  group order, the card line count, the query key outside `LIVE_KEY`, `statusKnown` ×3).
- E2E **8/9** killed (Presence store not redrawing, sessions ignored, no "+N more rooms", no
  summary on Rooms cards, no card on Home, Create room doing nothing, no "All rooms", the
  summary never synced). **Survivor:** showing statuses before the Presence sync
  (`known = true` in `RoomLiveLines`): the sync is too fast to observe in e2e. The rule itself
  was moved to `statusKnown` and is covered by the unit mutants V1–V3; there is no component
  test set-up in the project.

### Screenshots (`.screenshots/062/`, git-ignored)

Home and the card at 1280 and 1024, the empty card at both widths, the Rooms page at both
widths, Turkish card and Rooms page at 1280. Two fixes from the review: the room summary is
always under the name (it moved right or down with the name's length), and a status wraps only
after "·" (at 1024 "1 h 12 | min" broke, then overflowed when unbreakable): durations use
no-break spaces.

## Findings

1. Other members joining or leaving a room still reach Home and the Rooms page only on refocus
   or reload (S4 (a) of task 055): the room channel refetches the room page's queries, not the
   rooms list.
2. Durations on the cards contain no-break spaces; tests match them with `\s`.

## Not done

- No commit.
