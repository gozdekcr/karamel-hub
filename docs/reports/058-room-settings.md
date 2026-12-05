# 058 — Room settings (P3-08)

Prompts: `docs/prompts/058-room-settings-plan.md` (plan), `-v2` (decisions Q1–Q9, ADR-0041
to be written), `-v3` (ADR-0041 approved, coding).

## Decisions

| # | Question | Decision |
| --- | --- | --- |
| Q1 | Renaming a room | (a) owners rename; new `rename_room` |
| Q2 | Confirmation before deleting | (b) a simple dialog, focus on Cancel |
| Q3 | Form of the change | ADR-0041, superseding ADR-0014; accepted in 058-v3 |
| Q4 | Other members learn of a removal live | (a) a closed membership stays readable by the room's members for 1 minute |
| Q5 | Confirmations for role changes | (a) none for making or un-making an owner; step down and hand over ask |
| Q6 | Members' entry | (a) "Room settings" for everyone; members see the limit and Leave |
| Q7 | Role change while the dialog is open | (a) controls follow live; focus back to the title |
| Q8 | After leaving or deleting | (a) the Rooms page with one focused message |
| Q9 | Member limit field | (a) a number field and Save |

## What was built

- **Migration `room_settings`** (local only, not pushed): `rename_room` (owners, 1–50
  characters after trimming, `invalid_room_name`, `not_room_owner`, `not_room_member`), and
  the read policy on `room_memberships` with the 1-minute window on closed rows.
- **ADR-0041** accepted; ADR-0014 superseded; CLAUDE.md invariant, CURRENT_STATE, UI_UX §2.6,
  DATABASE §4, §5.5, §6, SECURITY §2.8 and §3.2, ROADMAP updated.
- `domain/rooms/roomPermissions`: what each role sees, the limit bounds, which leave dialog.
- `data/rooms/roomSettings` (the nine calls) and `useRoomSettings` (refetch after a change;
  leaving and deleting do not wait for a refetch). Seven new user error codes with TR/EN texts.
- `shared/ui/ConfirmDialog` (focus on Cancel); `shared/ui/Dialog` gained `titleRef`.
- `features/rooms`: `RoomSettingsDialog`, `LeaveRoomDialog`, the "Room settings" button on the
  room page, the message on the Rooms page.

## Tests (local stack, 2026-12-05)

- pgTAP **895/895** (new `room_settings_test.sql`, 22 tests; `api_error_test.sql` registry
  gained `rename_room`). The existing 873 passed unchanged with the new policy.
- Vitest **534/534**; oxlint and `tsc -b` clean.
- Playwright dev: 37 passed, 1 skipped with 4 workers. With the default 8 workers the font
  smoke test (`smoke.spec.ts` "uses Nunito") failed in two full runs; it passes alone, with 4
  workers and in the preview. Not related to this task's code; see Findings.
- Preview with CSP: **38/38**. `check:bundle` passed (62 files).
- Integration: 16/16 run alone. In one run right before a full e2e run, `roomRoles.test.ts`
  failed to load and one member-limit race failed; the next run alone passed. Not
  investigated further (see Findings).
- New `e2e/roomSettings.spec.ts` (4 tests, three users), twice in a row: 8/8. The removed
  member test in `e2e/roomPage.spec.ts` now checks that A sees the removal **without a
  reload** (it reloaded in task 057).

### Mutation testing

A temporary harness (deleted): file mutations restored with a hash check; database
mutations applied to the local container with `psql`, restored, and compared with the stored
definitions (identical afterwards). A grep that matched no test would not count as a kill.

- Unit: **13/13** killed (after adding tests for `setOwnerRole(…, false)` and for the error
  path of every call, which killed the first two survivors).
- SQL (pgTAP and e2e): **7/7** killed: members renaming, no trim, a 10-minute window, an
  inclusive edge, closed rows readable by anyone, and no window at all (killed by both e2e
  removal tests).
- E2E: **9/10** killed (after adding the check that members see no Members section). The
  survivor: removing `initialFocus` from `ConfirmDialog` is equivalent, as the browser
  focuses the first focusable element, which is Cancel.

### Screenshots (`.screenshots/058/`, git-ignored)

The creator's dialog (top and bottom) at 1280 and 1024, the owner's and the member's dialog,
the limit error, the remove, delete and leave confirmations, the creator's leave with the
successor error, the last member's warning, Turkish, and the Rooms page message. Checked by
eye. The temporary spec was deleted.

## Findings

1. The font smoke test is load-sensitive with 8 workers (`document.fonts.check` runs before
   the font has loaded).
2. One integration run failed when it ran right after other suites; it passed alone.
3. A renamed room reaches the other members only on refetch (`rooms` is not published), as
   written in ADR-0041.

## Not done

- No push of the migration (`room_settings` comes after `room_stats`; the user's step).
- No commit.
