import { describe, expect, it } from 'vitest'
import { elapsedStudyMs, type TimerSession } from './elapsed'
import { BREAK_MS, pomodoroState, WORK_MS } from './pomodoro'

const MIN = 60_000
const T0 = Date.UTC(2026, 11, 1, 9, 0)
const at = (minutes: number) => T0 + minutes * MIN
const session = (end: number | null, pauses: [number, number | null][] = []): TimerSession => ({
  startedAt: at(0),
  endedAt: end === null ? null : at(end),
  pauses: pauses.map(([s, e]) => ({ startedAt: at(s), endedAt: e === null ? null : at(e) })),
})

describe('Pomodoro lengths', () => {
  it('is 25 minutes of work and 5 minutes of break (UI_UX.md §3.3)', () => {
    expect(WORK_MS).toBe(25 * MIN)
    expect(BREAK_MS).toBe(5 * MIN)
  })
})

describe('pomodoroState', () => {
  it('starts in work phase 1 with 25 minutes left', () => {
    expect(pomodoroState(session(null), at(0))).toEqual({
      phase: 'work',
      round: 1,
      phaseStartedAt: at(0),
      phaseEndsAt: at(25),
      remainingMs: 25 * MIN,
    })
    expect(pomodoroState(session(null), at(24.5))).toMatchObject({ phase: 'work', remainingMs: 0.5 * MIN })
  })

  it('is breakDue at exactly 25:00, with the phase end for pause_session(at)', () => {
    expect(pomodoroState(session(null), at(25))).toEqual({ phase: 'breakDue', round: 1, phaseEndsAt: at(25) })
  })

  it('keeps the exact phase end when the page comes back much later (#68)', () => {
    // The page was closed at minute 10 and opened again at minute 70: the break is due from
    // 25:00, not from now, so the user is not credited with the 45 minutes away.
    expect(pomodoroState(session(null), at(70))).toEqual({ phase: 'breakDue', round: 1, phaseEndsAt: at(25) })
  })

  it('counts down the 5-minute break, then marks it over without ending it', () => {
    const onBreak = session(null, [[25, null]])
    expect(pomodoroState(onBreak, at(27))).toEqual({
      phase: 'break',
      round: 1,
      breakStartedAt: at(25),
      remainingMs: 3 * MIN,
      breakOver: false,
    })
    // After 5 minutes the break goes on until "Continue": the user is absent, not studying.
    expect(pomodoroState(onBreak, at(40))).toMatchObject({ phase: 'break', remainingMs: 0, breakOver: true })
  })

  it('starts the next work phase at "Continue", not 5 minutes after the break started', () => {
    // Break 25–33 (the user clicked Continue at 33): phase 2 runs 33–58.
    const afterContinue = session(null, [[25, 33]])
    expect(pomodoroState(afterContinue, at(40))).toEqual({
      phase: 'work',
      round: 2,
      phaseStartedAt: at(33),
      phaseEndsAt: at(58),
      remainingMs: 18 * MIN,
    })
    expect(pomodoroState(afterContinue, at(58))).toMatchObject({ phase: 'breakDue', round: 2, phaseEndsAt: at(58) })
  })

  it('counts rounds over several breaks', () => {
    const third = session(null, [[25, 30], [55, 61], [86, null]])
    expect(pomodoroState(third, at(88))).toMatchObject({ phase: 'break', round: 3, breakStartedAt: at(86) })
    const fourth = session(null, [[25, 30], [55, 61], [86, 91]])
    expect(pomodoroState(fourth, at(100))).toMatchObject({ phase: 'work', round: 4, phaseEndsAt: at(116) })
  })

  it('reports an ended session as ended', () => {
    expect(pomodoroState(session(40, [[25, 30]]), at(40))).toEqual({ phase: 'ended' })
  })

  it('study time excludes the breaks (#50)', () => {
    // Work 0–25, break 25–31, work 31–56, stopped at 56: 50 minutes of study.
    expect(elapsedStudyMs(session(56, [[25, 31]]), at(56))).toBe(50 * MIN)
  })
})
