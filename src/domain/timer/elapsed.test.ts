import { describe, expect, it } from 'vitest'
import {
  elapsedStudyMs,
  isPaused,
  openPause,
  splitDuration,
  wholeMinutes,
  type TimerSession,
} from './elapsed'

const MIN = 60_000
const T0 = Date.UTC(2026, 11, 1, 9, 0) // 09:00 UTC
const at = (minutes: number) => T0 + minutes * MIN
const session = (
  start: number,
  end: number | null,
  pauses: [number, number | null][] = [],
): TimerSession => ({
  startedAt: at(start),
  endedAt: end === null ? null : at(end),
  pauses: pauses.map(([s, e]) => ({ startedAt: at(s), endedAt: e === null ? null : at(e) })),
})

describe('elapsedStudyMs', () => {
  it('is server now − started_at for an active session without pauses', () => {
    expect(elapsedStudyMs(session(0, null), at(42))).toBe(42 * MIN)
  })

  it('subtracts closed pauses', () => {
    expect(elapsedStudyMs(session(0, null, [[10, 15], [20, 30]]), at(60))).toBe(45 * MIN)
  })

  it('stands still during an open pause', () => {
    const paused = session(0, null, [[10, 15], [40, null]])
    expect(elapsedStudyMs(paused, at(40))).toBe(35 * MIN)
    expect(elapsedStudyMs(paused, at(55))).toBe(35 * MIN)
    expect(elapsedStudyMs(paused, at(90))).toBe(35 * MIN)
  })

  it('uses the end time of a finished session, whatever now is', () => {
    const finished = session(0, 50, [[10, 20]])
    expect(elapsedStudyMs(finished, at(50))).toBe(40 * MIN)
    expect(elapsedStudyMs(finished, at(500))).toBe(40 * MIN)
  })

  it('is the same however often it is computed (no tick counting)', () => {
    const active = session(0, null, [[5, 8]])
    const values = [10, 10, 10].map((m) => elapsedStudyMs(active, at(m)))
    expect(values).toEqual([7 * MIN, 7 * MIN, 7 * MIN])
  })

  it('clips pauses to the session and never goes below zero', () => {
    // A pause sticking out of the session (e.g. after an edit) counts only inside it.
    expect(elapsedStudyMs(session(0, 30, [[-10, 5], [25, 40]]), at(60))).toBe(20 * MIN)
    // A local clock behind the start (before the offset is known) gives 0, not a negative.
    expect(elapsedStudyMs(session(0, null), at(-3))).toBe(0)
  })

  it('counts a session that is entirely paused as 0', () => {
    expect(elapsedStudyMs(session(0, 20, [[0, 20]]), at(30))).toBe(0)
  })
})

describe('openPause / isPaused', () => {
  it('finds the open pause of an active session', () => {
    const paused = session(0, null, [[10, 15], [40, null]])
    expect(openPause(paused)).toEqual({ startedAt: at(40), endedAt: null })
    expect(isPaused(paused)).toBe(true)
    expect(isPaused(session(0, null, [[10, 15]]))).toBe(false)
  })

  it('a finished session is never paused', () => {
    expect(isPaused({ ...session(0, 50), pauses: [{ startedAt: at(40), endedAt: null }] })).toBe(false)
  })
})

describe('wholeMinutes', () => {
  it('counts whole minutes like the database (ADR-0021)', () => {
    expect(wholeMinutes(59_999)).toBe(0)
    expect(wholeMinutes(60_000)).toBe(1)
    expect(wholeMinutes(25 * MIN + 59_999)).toBe(25)
    expect(wholeMinutes(-5)).toBe(0)
  })
})

describe('splitDuration', () => {
  it('splits into hours, minutes and seconds, dropping milliseconds', () => {
    expect(splitDuration(3_909_999)).toEqual({ hours: 1, minutes: 5, seconds: 9 })
    expect(splitDuration(25 * MIN)).toEqual({ hours: 0, minutes: 25, seconds: 0 })
    expect(splitDuration(-1)).toEqual({ hours: 0, minutes: 0, seconds: 0 })
  })
})
