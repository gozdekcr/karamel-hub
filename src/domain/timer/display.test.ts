import { describe, expect, it } from 'vitest'
import { formatClock, stopPlan, timerDisplay } from './display'

const MIN = 60_000
const T0 = Date.UTC(2026, 11, 2, 10, 0)

describe('timerDisplay — free mode', () => {
  it('counts study time and reports a running pause', () => {
    const session = {
      mode: 'free' as const,
      startedAt: T0,
      endedAt: null,
      pauses: [{ startedAt: T0 + 10 * MIN, endedAt: null }],
    }
    expect(timerDisplay(session, T0 + 15 * MIN)).toEqual({
      kind: 'free',
      paused: true,
      elapsedMs: 10 * MIN,
    })
  })
})

describe('timerDisplay — Pomodoro', () => {
  const pomodoro = (pauses: { startedAt: number; endedAt: number | null }[] = []) => ({
    mode: 'pomodoro' as const,
    startedAt: T0,
    endedAt: null,
    pauses,
  })

  it('counts down the work phase', () => {
    expect(timerDisplay(pomodoro(), T0 + 6 * MIN)).toEqual({
      kind: 'work',
      round: 1,
      remainingMs: 19 * MIN,
      phaseElapsedMs: 6 * MIN,
      elapsedMs: 6 * MIN,
    })
  })

  it('shows a break that is due but not stored yet, with study time stopped at 25:00', () => {
    // The page was closed: 40 minutes later the break is due from 10:25.
    expect(timerDisplay(pomodoro(), T0 + 40 * MIN)).toEqual({
      kind: 'break',
      round: 1,
      breakStartedAt: T0 + 25 * MIN,
      remainingMs: 0,
      breakOver: true,
      elapsedMs: 25 * MIN,
      stored: false,
    })
    expect(timerDisplay(pomodoro(), T0 + 27 * MIN)).toMatchObject({
      kind: 'break',
      remainingMs: 3 * MIN,
      breakOver: false,
      stored: false,
    })
  })

  it('shows a stored break and then the next round after Continue', () => {
    const onBreak = pomodoro([{ startedAt: T0 + 25 * MIN, endedAt: null }])
    expect(timerDisplay(onBreak, T0 + 26 * MIN)).toEqual({
      kind: 'break',
      round: 1,
      breakStartedAt: T0 + 25 * MIN,
      remainingMs: 4 * MIN,
      breakOver: false,
      elapsedMs: 25 * MIN,
      stored: true,
    })

    const continued = pomodoro([{ startedAt: T0 + 25 * MIN, endedAt: T0 + 32 * MIN }])
    expect(timerDisplay(continued, T0 + 33 * MIN)).toEqual({
      kind: 'work',
      round: 2,
      remainingMs: 24 * MIN,
      phaseElapsedMs: 1 * MIN,
      elapsedMs: 26 * MIN,
    })
  })
})

describe('stopPlan', () => {
  const pomodoro = (pauses: { startedAt: number; endedAt: number | null }[] = []) => ({
    mode: 'pomodoro' as const,
    startedAt: T0,
    endedAt: null,
    pauses,
  })

  it('ends now during work and during a stored break', () => {
    const working = pomodoro()
    const now = T0 + 12 * MIN + 30_000
    expect(stopPlan(working, timerDisplay(working, now), now)).toEqual({
      endedAt: undefined,
      minutes: 12,
    })
    const onBreak = pomodoro([{ startedAt: T0 + 25 * MIN, endedAt: null }])
    const later = T0 + 50 * MIN
    expect(stopPlan(onBreak, timerDisplay(onBreak, later), later)).toEqual({
      endedAt: undefined,
      minutes: 25,
    })
  })

  it('ends at the phase end when the break is due but not stored', () => {
    const session = pomodoro()
    const now = T0 + 40 * MIN
    expect(stopPlan(session, timerDisplay(session, now), now)).toEqual({
      endedAt: T0 + 25 * MIN,
      minutes: 25,
    })
  })

  it('ends a free session now', () => {
    const session = { mode: 'free' as const, startedAt: T0, endedAt: null, pauses: [] }
    const now = T0 + 90 * MIN
    expect(stopPlan(session, timerDisplay(session, now), now)).toEqual({
      endedAt: undefined,
      minutes: 90,
    })
  })
})

describe('formatClock', () => {
  it('writes minutes and seconds below an hour, hours from an hour on', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(65_000)).toBe('1:05')
    expect(formatClock(25 * MIN)).toBe('25:00')
    expect(formatClock(3_845_000)).toBe('1:04:05')
  })

  it('rounds elapsed time down and a countdown up', () => {
    expect(formatClock(59_999)).toBe('0:59')
    expect(formatClock(25 * MIN - 1, 'down')).toBe('25:00')
    expect(formatClock(1, 'down')).toBe('0:01')
    expect(formatClock(0, 'down')).toBe('0:00')
    expect(formatClock(-5, 'down')).toBe('0:00')
  })
})
