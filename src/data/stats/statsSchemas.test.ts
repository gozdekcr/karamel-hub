import { describe, expect, it } from 'vitest'
import { dailyMinutesSchema, streakSchema, todaySchema } from './statsSchemas'

describe('get_daily_minutes rows', () => {
  it('turns rows into the domain shape', () => {
    expect(
      dailyMinutesSchema.parse([
        { day: '2026-12-01', study_seconds: 0, minutes: 0 },
        { day: '2026-12-02', study_seconds: 1548, minutes: 25 },
      ]),
    ).toEqual([
      { day: '2026-12-01', studySeconds: 0, minutes: 0 },
      { day: '2026-12-02', studySeconds: 1548, minutes: 25 },
    ])
  })

  it('accepts an empty result', () => {
    expect(dailyMinutesSchema.parse([])).toEqual([])
  })

  it('refuses a bad date, a negative or a fractional number', () => {
    const refused = (row: object) => dailyMinutesSchema.safeParse([row]).success
    expect(refused({ day: '2026-02-30', study_seconds: 0, minutes: 0 })).toBe(false)
    expect(refused({ day: '2026-12-02', study_seconds: -1, minutes: 0 })).toBe(false)
    expect(refused({ day: '2026-12-02', study_seconds: 1.5, minutes: 0 })).toBe(false)
  })
})

describe('get_streak result', () => {
  it('reads the single row', () => {
    expect(streakSchema.parse([{ current_streak: 3, longest_streak: 7 }])).toEqual({ current: 3, longest: 7 })
  })

  it('refuses anything but exactly one row', () => {
    expect(streakSchema.safeParse([]).success).toBe(false)
    expect(
      streakSchema.safeParse([
        { current_streak: 1, longest_streak: 1 },
        { current_streak: 2, longest_streak: 2 },
      ]).success,
    ).toBe(false)
  })
})

describe('get_today result', () => {
  it('turns the bounds into epoch milliseconds', () => {
    expect(
      todaySchema.parse([
        {
          day: '2026-12-02',
          day_started_at: '2026-12-01T21:00:00+00:00',
          day_ends_at: '2026-12-02T21:00:00+00:00',
          study_seconds: 600,
          timezone: 'Europe/Istanbul',
        },
      ]),
    ).toEqual({
      day: '2026-12-02',
      dayStartedAt: Date.UTC(2026, 11, 1, 21),
      dayEndsAt: Date.UTC(2026, 11, 2, 21),
      studySeconds: 600,
      timezone: 'Europe/Istanbul',
    })
  })

  it('refuses a missing timestamp', () => {
    expect(
      todaySchema.safeParse([
        { day: '2026-12-02', day_started_at: 'x', day_ends_at: 'y', study_seconds: 0, timezone: 'UTC' },
      ]).success,
    ).toBe(false)
  })
})
