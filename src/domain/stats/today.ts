import { elapsedStudyMs, wholeMinutes, type TimerSession } from '@/domain/timer/elapsed'

// Today's study time with the running session (ADR-0036). SQL gives today's finished
// seconds and when today started and ends in the user's timezone (get_today); this adds the
// running session's part inside today. No midnight arithmetic here: the day's bounds come
// from SQL. `now` is the server's time (the local clock corrected by the server_time()
// offset, domain/timer/clock.ts), like the timer's.

export type TodayWindow = {
  /** Start of today in the user's timezone (epoch ms). */
  dayStartedAt: number
  /** End of today = start of tomorrow (epoch ms). */
  dayEndsAt: number
  /** Study seconds of today's finished sessions, from SQL. */
  studySeconds: number
}

/**
 * Milliseconds of the running session inside today, up to `now`: the part after today's
 * start (a session that began yesterday counts only from midnight) and before today's end,
 * minus the pauses in that part (a pause across midnight counts only after midnight; an open
 * pause until `now`). A finished session adds nothing: SQL already counted it.
 */
export function liveTodayMs(today: TodayWindow, session: TimerSession | null, now: number): number {
  if (!session || session.endedAt !== null) return 0
  const from = Math.max(session.startedAt, today.dayStartedAt)
  const to = Math.min(now, today.dayEndsAt)
  if (to <= from) return 0
  return elapsedStudyMs({ startedAt: from, endedAt: to, pauses: session.pauses }, now)
}

/** Today's study minutes: SQL's seconds plus the live part, then rounded down (K2). */
export function todayMinutes(today: TodayWindow, session: TimerSession | null, now: number): number {
  return wholeMinutes(today.studySeconds * 1000 + liveTodayMs(today, session, now))
}

/** Today has ended: the client fetches get_today again (P2-05). */
export function isDayOver(today: TodayWindow, now: number): boolean {
  return now >= today.dayEndsAt
}
