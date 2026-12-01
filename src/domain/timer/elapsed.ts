// Elapsed study time of a session (ADR-0003): (end or server now) − started_at − pauses.
// Computed from stored times every time it is shown, never by counting ticks, so a closed
// tab, a sleeping laptop or a second device all show the same value. Pure TypeScript
// (ADR-0002); times are epoch milliseconds (data/ converts the database's timestamps).

export type TimeSpan = {
  startedAt: number
  /** null = still running (an active session, or the pause happening now). */
  endedAt: number | null
}

export type TimerSession = TimeSpan & {
  pauses: readonly TimeSpan[]
}

/** Length of the part of [start, end) that lies inside [from, to); never negative. */
function overlap(start: number, end: number, from: number, to: number): number {
  return Math.max(0, Math.min(end, to) - Math.max(start, from))
}

/**
 * Study time in milliseconds at `now` (server time): the session's span up to its end (or
 * `now` while active) minus the pauses inside it. A pause still open counts until `now`.
 * Pauses are clipped to the session, so data written by edits (#51) cannot make it negative.
 */
export function elapsedStudyMs(session: TimerSession, now: number): number {
  const end = session.endedAt ?? now
  const total = Math.max(0, end - session.startedAt)
  const paused = session.pauses.reduce(
    (sum, pause) => sum + overlap(pause.startedAt, pause.endedAt ?? now, session.startedAt, end),
    0,
  )
  return Math.max(0, total - paused)
}

/** The open pause of an active session, if it is paused now. */
export function openPause(session: TimerSession): TimeSpan | undefined {
  if (session.endedAt !== null) return undefined
  return session.pauses.find((pause) => pause.endedAt === null)
}

export function isPaused(session: TimerSession): boolean {
  return openPause(session) !== undefined
}

/** Whole minutes, as the database counts study minutes (ADR-0021). */
export function wholeMinutes(ms: number): number {
  return Math.floor(Math.max(0, ms) / 60_000)
}

/** Hours, minutes and seconds for a clock display ("1:05:09"); the UI formats them. */
export function splitDuration(ms: number): { hours: number; minutes: number; seconds: number } {
  const totalSeconds = Math.floor(Math.max(0, ms) / 1000)
  return {
    hours: Math.floor(totalSeconds / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  }
}
