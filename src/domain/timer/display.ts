import {
  elapsedStudyMs,
  isPaused,
  splitDuration,
  wholeMinutes,
  type TimerSession,
} from './elapsed'
import { BREAK_MS, pomodoroState, WORK_MS } from './pomodoro'

// What the timer card and the timer strip show for an active session at `now` (server time),
// built from elapsed.ts and pomodoro.ts (P1-12). Recomputed on every render from the stored
// times, never counted (ADR-0003).

export type TimerDisplay =
  | {
      kind: 'free'
      paused: boolean
      /** Study time so far. */
      elapsedMs: number
    }
  | {
      kind: 'work'
      round: number
      /** Countdown of the 25-minute work phase. */
      remainingMs: number
      /** How much of the work phase has passed. */
      phaseElapsedMs: number
      elapsedMs: number
    }
  | {
      kind: 'break'
      round: number
      breakStartedAt: number
      /** Countdown of the suggested 5 minutes; 0 once they have passed. */
      remainingMs: number
      breakOver: boolean
      elapsedMs: number
      /**
       * false = the work phase is over but the break is not stored yet: the client must call
       * pause_session(breakStartedAt) (#68). Shown as a break already, so the page does not
       * flicker while the call runs.
       */
      stored: boolean
    }

export function timerDisplay(
  session: TimerSession & { mode: 'pomodoro' | 'free' },
  now: number,
): TimerDisplay {
  if (session.mode === 'free') {
    return { kind: 'free', paused: isPaused(session), elapsedMs: elapsedStudyMs(session, now) }
  }

  const state = pomodoroState(session, now)
  switch (state.phase) {
    case 'work':
      return {
        kind: 'work',
        round: state.round,
        remainingMs: state.remainingMs,
        phaseElapsedMs: WORK_MS - state.remainingMs,
        elapsedMs: elapsedStudyMs(session, now),
      }
    case 'breakDue': {
      // Studying stopped at the phase end; the stored break will start exactly there.
      const remainingMs = Math.max(0, state.phaseEndsAt + BREAK_MS - now)
      return {
        kind: 'break',
        round: state.round,
        breakStartedAt: state.phaseEndsAt,
        remainingMs,
        breakOver: remainingMs === 0,
        elapsedMs: elapsedStudyMs(session, state.phaseEndsAt),
        stored: false,
      }
    }
    case 'break':
      return {
        kind: 'break',
        round: state.round,
        breakStartedAt: state.breakStartedAt,
        remainingMs: state.remainingMs,
        breakOver: state.breakOver,
        elapsedMs: elapsedStudyMs(session, now),
        stored: true,
      }
    case 'ended':
      // An ended session is not active; shown as its final study time.
      return { kind: 'free', paused: false, elapsedMs: elapsedStudyMs(session, now) }
  }
}

/**
 * Stop: the end time to send (undefined = now) and the study minutes it gives. A Pomodoro
 * break that is due but not stored yet ends the session at the phase end, so the minutes
 * after it are not counted as study (#68); otherwise the session ends now.
 */
export function stopPlan(
  session: TimerSession,
  display: TimerDisplay,
  now: number,
): { endedAt: number | undefined; minutes: number } {
  const endedAt = display.kind === 'break' && !display.stored ? display.breakStartedAt : undefined
  return { endedAt, minutes: wholeMinutes(elapsedStudyMs(session, endedAt ?? now)) }
}

/**
 * A clock text: "4:05" below an hour, "1:04:05" from an hour on. A countdown is rounded up to
 * the next second ("25:00" right after the start, "0:00" only at the end); elapsed time is
 * rounded down.
 */
export function formatClock(ms: number, direction: 'up' | 'down' = 'up'): string {
  const whole = direction === 'down' ? Math.ceil(Math.max(0, ms) / 1000) * 1000 : ms
  const { hours, minutes, seconds } = splitDuration(whole)
  const ss = String(seconds).padStart(2, '0')
  if (hours === 0) return `${minutes}:${ss}`
  return `${hours}:${String(minutes).padStart(2, '0')}:${ss}`
}
