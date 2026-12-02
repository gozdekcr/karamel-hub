import { describe, expect, it } from 'vitest'
import { dataRange, isCurrentRange, isFutureRange, rangeOf, shiftRange, weeksOf } from './statsRange'

describe('statistics range (D1)', () => {
  it('finds the Monday–Sunday week and the month of a day', () => {
    expect(rangeOf('week', '2026-12-02')).toEqual({ from: '2026-11-30', to: '2026-12-06' })
    expect(rangeOf('month', '2026-12-02')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })

  it('moves by weeks across months and years', () => {
    const week = rangeOf('week', '2026-12-30')
    expect(shiftRange('week', week, 1)).toEqual({ from: '2027-01-04', to: '2027-01-10' })
    expect(shiftRange('week', week, -1)).toEqual({ from: '2026-12-21', to: '2026-12-27' })
  })

  it('moves by months, February and year ends included', () => {
    const january = rangeOf('month', '2027-01-31')
    expect(shiftRange('month', january, 1)).toEqual({ from: '2027-02-01', to: '2027-02-28' })
    expect(shiftRange('month', january, -1)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })

  it('knows the current and future ranges', () => {
    const week = { from: '2026-11-30', to: '2026-12-06' }
    expect(isCurrentRange(week, '2026-11-30')).toBe(true)
    expect(isCurrentRange(week, '2026-12-06')).toBe(true)
    expect(isCurrentRange(week, '2026-12-07')).toBe(false)
    expect(isFutureRange(week, '2026-11-29')).toBe(true)
    expect(isFutureRange(week, '2026-11-30')).toBe(false)
  })

  it('loads whole weeks; a week view loads just the week', () => {
    expect(dataRange({ from: '2026-11-30', to: '2026-12-06' })).toEqual({ from: '2026-11-30', to: '2026-12-06' })
    expect(dataRange({ from: '2026-02-01', to: '2026-02-28' })).toEqual({ from: '2026-01-26', to: '2026-03-01' })
  })

  it('lists the weeks touching a month', () => {
    expect(weeksOf({ from: '2026-11-01', to: '2026-11-30' }).map((w) => w.from)).toEqual([
      '2026-10-26',
      '2026-11-02',
      '2026-11-09',
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
    ])
  })
})
