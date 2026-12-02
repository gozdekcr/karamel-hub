import { describe, expect, it } from 'vitest'
import type { TimerSession } from '@/domain/timer/elapsed'
import { isDayOver, liveTodayMs, todayMinutes, type TodayWindow } from './today'

const MIN = 60_000
// Today in Istanbul (UTC+3): 2026-12-02 00:00 = 2026-12-01 21:00 UTC.
const DAY_START = Date.UTC(2026, 11, 1, 21, 0)
const DAY_END = DAY_START + 24 * 60 * MIN
const at = (minutesAfterMidnight: number) => DAY_START + minutesAfterMidnight * MIN
const today = (studySeconds = 0): TodayWindow => ({
  dayStartedAt: DAY_START,
  dayEndsAt: DAY_END,
  studySeconds,
})
const running = (start: number, pauses: [number, number | null][] = []): TimerSession => ({
  startedAt: at(start),
  endedAt: null,
  pauses: pauses.map(([s, e]) => ({ startedAt: at(s), endedAt: e === null ? null : at(e) })),
})

describe('liveTodayMs', () => {
  it('is 0 without a running session', () => {
    expect(liveTodayMs(today(), null, at(60))).toBe(0)
  })

  it('is 0 for a finished session (SQL already counted it)', () => {
    const finished: TimerSession = { startedAt: at(10), endedAt: at(40), pauses: [] }
    expect(liveTodayMs(today(), finished, at(60))).toBe(0)
  })

  it('counts a session that started today from its start', () => {
    expect(liveTodayMs(today(), running(30), at(75))).toBe(45 * MIN)
  })

  it('counts a session that started before today only from midnight', () => {
    expect(liveTodayMs(today(), running(-60), at(20))).toBe(20 * MIN)
  })

  it('subtracts only the part after midnight of a pause across midnight', () => {
    // Started 23:00 yesterday, paused 23:50 – 00:30, now 01:00 → 00:30 – 01:00 = 30 min.
    expect(liveTodayMs(today(), running(-60, [[-10, 30]]), at(60))).toBe(30 * MIN)
  })

  it('stands still during an open pause that began before midnight', () => {
    const paused = running(-60, [[-10, null]])
    expect(liveTodayMs(today(), paused, at(5))).toBe(0)
    expect(liveTodayMs(today(), paused, at(50))).toBe(0)
  })

  it('subtracts an open pause until now', () => {
    expect(liveTodayMs(today(), running(0, [[30, null]]), at(45))).toBe(30 * MIN)
  })

  it('stops at the end of today when today is over and not fetched again', () => {
    expect(liveTodayMs(today(), running(23 * 60), DAY_END + 30 * MIN)).toBe(60 * MIN)
  })

  it('is 0 when now is before the session start (clock offset)', () => {
    expect(liveTodayMs(today(), running(30), at(29))).toBe(0)
  })
})

describe('todayMinutes', () => {
  it('adds SQL seconds and the live part, then rounds down (K2)', () => {
    // 12 min 54 s finished + 12 min 6 s live = 25 min exactly.
    const live = running(100)
    expect(todayMinutes(today(12 * 60 + 54), live, at(100) + 12 * MIN + 6_000)).toBe(25)
    expect(todayMinutes(today(12 * 60 + 54), live, at(100) + 12 * MIN + 5_999)).toBe(24)
  })

  it('is the SQL minutes without a running session', () => {
    expect(todayMinutes(today(1499), null, at(600))).toBe(24)
    expect(todayMinutes(today(1500), null, at(600))).toBe(25)
  })
})

describe('isDayOver', () => {
  it('is false before the end of today and true from it on', () => {
    expect(isDayOver(today(), DAY_END - 1)).toBe(false)
    expect(isDayOver(today(), DAY_END)).toBe(true)
  })
})
