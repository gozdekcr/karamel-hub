# 057 — Room page (P3-07)

Prompts: `docs/prompts/057-room-page-plan.md` (plan), `-v2` (decisions Q1–Q9, coding),
`-v3` (decisions on the findings, the rest of the work). No migration.

## Decisions (task 057-v2)

| # | Question | Decision |
| --- | --- | --- |
| Q1 | Where room channels are opened | (a) for the whole signed-in app; "online" = the app is open |
| Q2 | Channels per room | one `room:<id>` channel: Presence, chat, memberships |
| Q3 | "Former member" in chat | (a) not a current member of this room |
| Q4 | New messages after an event | (a) fetch since the latest held − 10 s, dedupe by id |
| Q5 | The Week / Month bar | (a) moved to `shared/ui/RangeBar` |
| Q6 | Chat announcements | (a) log silent; a separate region speaks others' new messages |
| Q7 | Live sessions refresh | (a) on events and on focus only |
| Q8 | Sign-out test for room channels | the proposed e2e test |
| Q9 | Own live timer across tabs | later (Suggestions) |
| Quota | DELETE bindings | only on `room_memberships` |

Decisions on the findings (task 057-v3): the removal gap is an accepted limitation
(SECURITY §2.8, reconsidered in P3-08); the zodConfig fix is accepted; the time card test is
independent of the time of day.

## What was built

- `domain/rooms`: `memberStatus` (status, order, summary counts), `liveSummary` (announce
  only on a change, at most every 30 s), `chatLog` (trim and length, merge, the newer-query
  start, author kind, day separators, others' new messages).
- `data/rooms`: live sessions (`ended_at is null`, explicit user filter), `get_room_stats`,
  chat pages (keyset on `created_at`, `id`), newer messages, send; hooks with query keys
  under `['rooms']`.
- `data/realtime`: binding lists (`bindings.ts`, tested), `sessionChanges`, the user
  channel's session bindings, the room channels registry (`roomChannels.ts`).
- `features/rooms`: `LiveSummary`, `MemberList`, `RoomTimeCard`, `RoomChat`, the full
  `RoomPage` and its CSS.
- The range bar and its hook moved out of the Statistics feature; its texts moved to the
  `common` namespace.
- **zodConfig fix:** the production build put schema modules into a shared chunk that ran
  before `z.config({ jitless: true })`, which caused CSP violations (`eval`) in the preview.
  Every module that imports zod now imports `@/data/zodConfig` first; an architecture test
  enforces it.

## Tests (all on the local stack, 2026-12-05)

- Vitest 492/492; oxlint and `tsc -b` clean.
- Playwright dev: 33 passed, 1 skipped (the CSP test runs only in preview). Preview with
  CSP: 34 passed. `e2e/roomPage.spec.ts` (5 tests) also ran 3 times in a row: 15/15.
- Earlier in the task: `check:bundle` passed, integration 16/16, pgTAP 873/873 (not rerun
  after the last test-only changes).
- **Time card test:** the seeded study is on last week's Monday (shown with
  `?view=week&from=…`); the live part starts no earlier than today's start
  (`greatest(…, today start)`), and the minutes are compared with a range, as in P2-05.
- **Channel readiness in e2e:** the tests now wait for Realtime's "Subscribed to
  PostgreSQL" system message, not only the join reply. The first run on a cold dev server
  failed once because an event came before the server streamed changes.

### Mutation testing

A temporary harness changed one exact string, ran one test command, restored the file and
checked its hash; the hash of `src/` and `e2e/` was identical before and after. A grep that
matched no test would count as not killed. The harness was deleted.

- Unit (Vitest): **25/25 killed** (ended session still studying, Presence ignored, order,
  paused counting, no throttle, announcing without a change, "Former member", the 10 s
  overlap, own messages announced, whitespace-only, 501 characters, no dedupe, a DELETE
  binding on `sessions`, unfiltered chat, unknown users, no statistics refetch, the
  `ended_at` filter, the user and room filters, the keyset tie-break, untrimmed send, the
  body schema).
- E2E (Playwright): **15/18 killed.** Survivors:
  - "Former member" mutation in `chatAuthor`: equivalent in the UI, because `RoomChat`
    falls back to "Former member" for a name it does not know. Killed by the unit test.
  - No `removeAllChannels` on sign-out, and no layout release alone: each alone is
    equivalent, as expected (two independent ways to close the channels). Both removed
    together: killed.

### Screenshots (`.screenshots/057/`, git-ignored)

`room-1280`, `room-1024`, `room-explain-toolong-1280/1024`, `room-tr-1280`, `alone-1280`,
`statistics-tr-1280`. Checked by eye: two columns at 1280, one at 1024; status marks and
texts; "Former member" in chat; Turkish texts fit; the too-long alert; the alone note and
empty chat; the Statistics page after the range bar move looks as before. At 1280 the date
range in the narrow time card wraps to two lines (readable). The temporary spec was
deleted.

## Findings

1. **Other members see a removal only after a refetch** (accepted, SECURITY §2.8).
2. During coding (task 057-v2), two existing files were changed by other means than the
   Edit tool (`roomsSchemas.ts` by a script, `useUserChannel.ts` rewritten) and a no-op
   `sed` ran on a new spec. In 057-v3 only Edit was used for existing files.
3. Two files were moved with `git mv`, so their renames are staged in the index.
4. The Turkish texts were checked for key parity and in one screenshot, not by a native
   reviewer.

## Not done

- No migration, nothing pushed, no commit.
- Q9 and the suggestions below.

## Suggestions

- Q9: the user's own timer updates live across tabs.
- Q7 (b): a periodic refetch of live sessions as a safety net.
- A live removal signal for other members (P3-08).
- A roommate whose account is deleted produces no event for the room.
- Keep the date range on one line in the narrow time card.
