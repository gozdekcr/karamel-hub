# 027 — Timer UI (P1-12), v2

Date: 2026-12-02 · Prompt: [027-timer-ui-v2.md](../prompts/027-timer-ui-v2.md)

## 1. What changed

- **Decisions recorded** in UI_UX.md (§1 strip, §2.2 timer card, §3.3, §4): the choice
  carries over to the next session; Continue can be pressed before the 5 minutes are over;
  Stop on a break that is due but not stored ends the session at 25:00. The "for the user's
  review" marks of task 027 are now "Decided (tasks 027, 027-v2)".
- **Strip:** on a Pomodoro break it has **Continue** next to Stop (enabled once the break
  is stored, like on the card). Errors of Continue and Stop show in the strip.
- **First-session line:** a user who has never had a session sees "Ready for your first
  session? Choose a mode and press Start." on the idle timer card (UI_UX.md §4). Read with
  `hasAnySession()` (a head-only count on `sessions`, RLS: own rows), refreshed after every
  timer action.
- No new migration in this round.

## 2. Tests and checks (2026-12-02, local stack)

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` | clean |
| `npm test` (Vitest) | 15 files, 182 tests, pass |
| `npm run test:e2e` | 14 passed |

`e2e/timer.spec.ts` now also checks: the first-session line before the first session and its
absence after it; Continue in the strip on the Courses page (the strip then shows
"Studying" and no Continue; Home shows round 2); Continue on the card after a 40-minute
absence (round 2, then Stop saves 25 min).

## 3. Not done

- The hosted push of `20261202095101_server_time.sql` (task 027) is still the user's step.
