import { describe, expect, it } from 'vitest'
import { dataRange } from './statsRange'
import { dailyGoalCount, weekGoalStatus, weeklyGoalCount } from './goalProgress'
import type { DayMinutes } from './totals'

// Week of Monday 2026-11-23 … Sunday 2026-11-29; "today" is Wednesday 2026-11-25.
const week = { from: '2026-11-23', to: '2026-11-29' }
const day = (d: string, minutes: number): DayMinutes => ({ day: d, minutes })

describe('dailyGoalCount (D11)', () => {
  it('has no count without a goal', () => {
    expect(dailyGoalCount([], week, null, '2026-11-25')).toBeNull()
    expect(dailyGoalCount([], week, 0, '2026-11-25')).toBeNull()
  })

  it('today met: counts in both numerator and denominator', () => {
    const days = [day('2026-11-23', 60), day('2026-11-24', 10), day('2026-11-25', 60)]
    expect(dailyGoalCount(days, week, 60, '2026-11-25')).toEqual({ met: 2, counted: 3 })
  })

  it('today not met yet: left out entirely (not a miss before it ends)', () => {
    const days = [day('2026-11-23', 60), day('2026-11-24', 10), day('2026-11-25', 59)]
    expect(dailyGoalCount(days, week, 60, '2026-11-25')).toEqual({ met: 1, counted: 2 })
  })

  it('exactly the goal counts as met', () => {
    expect(dailyGoalCount([day('2026-11-23', 60)], week, 60, '2026-11-23')).toEqual({ met: 1, counted: 1 })
  })

  it('future days are not counted; a missing day counts as 0 minutes', () => {
    expect(dailyGoalCount([], week, 30, '2026-11-25')).toEqual({ met: 0, counted: 2 })
  })

  it('a past range counts all its days', () => {
    expect(dailyGoalCount([day('2026-11-29', 30)], week, 30, '2026-12-02')).toEqual({ met: 1, counted: 7 })
  })

  it('on the first day, nothing studied yet: 0 of 0', () => {
    expect(dailyGoalCount([], week, 30, '2026-11-23')).toEqual({ met: 0, counted: 0 })
  })
})

describe('weekGoalStatus (task 037-v5)', () => {
  it('this week not met yet: the minutes left', () => {
    const days = [day('2026-11-23', 300), day('2026-11-25', 24)]
    expect(weekGoalStatus(days, week, 600, '2026-11-25')).toEqual({ kind: 'left', minutes: 276 })
  })

  it('this week met (exactly the goal): met', () => {
    expect(weekGoalStatus([day('2026-11-24', 600)], week, 600, '2026-11-25')).toEqual({ kind: 'met' })
  })

  it('on Sunday the week has not ended yet: still the minutes left', () => {
    expect(weekGoalStatus([], week, 60, '2026-11-29')).toEqual({ kind: 'left', minutes: 60 })
  })

  it('a past week: met or missed', () => {
    expect(weekGoalStatus([day('2026-11-24', 599)], week, 600, '2026-11-30')).toEqual({ kind: 'missed' })
    expect(weekGoalStatus([day('2026-11-24', 600)], week, 600, '2026-11-30')).toEqual({ kind: 'met' })
  })

  it('nothing without a goal or for a future week', () => {
    expect(weekGoalStatus([], week, null, '2026-11-25')).toBeNull()
    expect(weekGoalStatus([], week, 600, '2026-11-22')).toBeNull()
  })
})

describe('weeklyGoalCount (D8, D11)', () => {
  // November 2026: Sunday 1st … Monday 30th; full weeks touching it: Oct 26 … Dec 6.
  const november = { from: '2026-11-01', to: '2026-11-30' }

  it('loads whole weeks around the month', () => {
    expect(dataRange(november)).toEqual({ from: '2026-10-26', to: '2026-12-06' })
  })

  it('counts the full weeks touching the month, minutes outside the month included', () => {
    // Week of Oct 26: 6 h in October + 1 h on Nov 1 = 7 h → met with a 7 h goal.
    const days = [day('2026-10-28', 360), day('2026-11-01', 60), day('2026-11-03', 420)]
    // Today is Saturday Nov 14: weeks Oct 26, Nov 2, Nov 9 (current), later weeks future.
    expect(weeklyGoalCount(days, november, 420, '2026-11-14')).toEqual({ met: 2, counted: 2 })
  })

  it('this week met: counts in both numerator and denominator', () => {
    const days = [day('2026-11-23', 300), day('2026-11-25', 300)]
    expect(weeklyGoalCount(days, week, 600, '2026-11-25')).toEqual({ met: 1, counted: 1 })
  })

  it('this week not met yet: left out entirely', () => {
    const days = [day('2026-11-23', 300), day('2026-11-25', 299)]
    expect(weeklyGoalCount(days, week, 600, '2026-11-25')).toEqual({ met: 0, counted: 0 })
  })

  it('a past week below the goal counts as not met', () => {
    expect(weeklyGoalCount([day('2026-11-24', 100)], week, 600, '2026-11-30')).toEqual({ met: 0, counted: 1 })
  })

  it('has no count without a goal', () => {
    expect(weeklyGoalCount([], november, null, '2026-11-14')).toBeNull()
  })
})
