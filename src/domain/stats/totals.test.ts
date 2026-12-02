import { describe, expect, it } from 'vitest'
import { monthlyTotals, sumMinutes, weeklyTotals, type DayMinutes } from './totals'

// Daily minutes as SQL returns them (one row per day).
const days: DayMinutes[] = [
  { day: '2026-11-29', minutes: 10 }, // Sunday (week of 11-23)
  { day: '2026-11-30', minutes: 30 }, // Monday
  { day: '2026-12-01', minutes: 0 },
  { day: '2026-12-02', minutes: 45 },
  { day: '2026-12-06', minutes: 25 }, // Sunday
  { day: '2026-12-07', minutes: 60 }, // next Monday
]

describe('sumMinutes', () => {
  it('sums the days inside the range, both ends included', () => {
    expect(sumMinutes(days, { from: '2026-11-30', to: '2026-12-06' })).toBe(100)
  })

  it('is 0 for a range without data', () => {
    expect(sumMinutes(days, { from: '2027-01-01', to: '2027-01-31' })).toBe(0)
  })
})

describe('weeklyTotals', () => {
  it('groups by Monday-to-Sunday weeks, oldest first', () => {
    expect(weeklyTotals([...days].reverse())).toEqual([
      { start: '2026-11-23', minutes: 10 },
      { start: '2026-11-30', minutes: 100 },
      { start: '2026-12-07', minutes: 60 },
    ])
  })
})

describe('monthlyTotals', () => {
  it('groups by month, oldest first', () => {
    expect(monthlyTotals(days)).toEqual([
      { start: '2026-11-01', minutes: 40 },
      { start: '2026-12-01', minutes: 130 },
    ])
  })
})
