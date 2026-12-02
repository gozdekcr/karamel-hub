import { describe, expect, it } from 'vitest'
import { dailyAverage, startedDays } from './average'

const week = { from: '2026-11-23', to: '2026-11-29' }

describe('daily average (D9)', () => {
  it('divides by the days that have started, today included', () => {
    expect(startedDays(week, '2026-11-25')).toBe(3)
    const days = [
      { day: '2026-11-23', minutes: 60 },
      { day: '2026-11-24', minutes: 0 },
      { day: '2026-11-25', minutes: 31 },
    ]
    expect(dailyAverage(days, week, '2026-11-25')).toBe(30) // 91 ÷ 3 = 30.33 → 30
  })

  it('does not count future days', () => {
    expect(dailyAverage([{ day: '2026-11-23', minutes: 70 }], week, '2026-11-23')).toBe(70)
  })

  it('divides a past range by all its days', () => {
    expect(startedDays(week, '2026-12-02')).toBe(7)
    expect(dailyAverage([{ day: '2026-11-29', minutes: 70 }], week, '2026-12-02')).toBe(10)
  })

  it('ignores days outside the range (the month view loads whole weeks)', () => {
    const days = [
      { day: '2026-11-22', minutes: 600 },
      { day: '2026-11-23', minutes: 70 },
    ]
    expect(dailyAverage(days, week, '2026-11-23')).toBe(70)
  })

  it('is 0 for a range that has not started', () => {
    expect(startedDays(week, '2026-11-22')).toBe(0)
    expect(dailyAverage([], week, '2026-11-22')).toBe(0)
  })
})
