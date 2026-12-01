import { openPause, type TimerSession } from './elapsed'

// Pomodoro phases (UI_UX.md §3.3, #68; DATABASE.md §5.1): 25 minutes of work, then a break.
// The break starts automatically at the exact end of the work phase, even if the page was
// closed; it is stored as a pause and lasts until the user clicks "Continue" (5 minutes is
// the suggested length, not a limit). There is no manual pause in Pomodoro (task 025-v2), so
// every pause is a break. The work phase starts at the last "Continue" or at the start —
// the same rule as pause_session in the database.

export const WORK_MS = 25 * 60_000
export const BREAK_MS = 5 * 60_000

export type PomodoroState =
  | {
      phase: 'work'
      /** 1 for the first work phase, 2 after the first break, … */
      round: number
      phaseStartedAt: number
      /** When the work phase ends: the break starts here (pause_session's `at`). */
      phaseEndsAt: number
      remainingMs: number
    }
  | {
      /** The work phase is over but no break is stored yet: call pause_session(phaseEndsAt). */
      phase: 'breakDue'
      round: number
      phaseEndsAt: number
    }
  | {
      phase: 'break'
      round: number
      breakStartedAt: number
      /** Time left of the suggested 5 minutes; 0 once they have passed. */
      remainingMs: number
      /** true after 5 minutes: time to show "Continue" prominently and notify (#69). */
      breakOver: boolean
    }
  | { phase: 'ended' }

/** Where an active Pomodoro session is at `now` (server time). */
export function pomodoroState(session: TimerSession, now: number): PomodoroState {
  if (session.endedAt !== null) return { phase: 'ended' }

  const round = session.pauses.filter((pause) => pause.endedAt !== null).length + 1
  const pause = openPause(session)
  if (pause) {
    const remainingMs = Math.max(0, pause.startedAt + BREAK_MS - now)
    return {
      phase: 'break',
      // The break after work phase `round` (closed breaks + 1, like the work phase before it).
      round,
      breakStartedAt: pause.startedAt,
      remainingMs,
      breakOver: remainingMs === 0,
    }
  }

  const phaseStartedAt = session.pauses.reduce(
    (latest, p) => (p.endedAt !== null && p.endedAt > latest ? p.endedAt : latest),
    session.startedAt,
  )
  const phaseEndsAt = phaseStartedAt + WORK_MS
  if (now >= phaseEndsAt) return { phase: 'breakDue', round, phaseEndsAt }
  return { phase: 'work', round, phaseStartedAt, phaseEndsAt, remainingMs: phaseEndsAt - now }
}
