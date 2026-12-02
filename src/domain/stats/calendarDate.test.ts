import { describe, expect, it } from 'vitest'
import {
  addDays,
  isIsoDate,
  monthEnd,
  monthRange,
  monthStart,
  weekRange,
  weekStart,
} from './calendarDate'

describe('isIsoDate', () => {
  it('accepts real calendar dates only', () => {
    expect(isIsoDate('2026-12-02')).toBe(true)
    expect(isIsoDate('2028-02-29')).toBe(true)
    expect(isIsoDate('2026-02-29')).toBe(false)
    expect(isIsoDate('2026-13-01')).toBe(false)
    expect(isIsoDate('2026-1-01')).toBe(false)
    expect(isIsoDate('2026-12-02T00:00')).toBe(false)
  })
})

describe('addDays', () => {
  it('crosses months and years', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
  })

  it('is not affected by daylight saving (calendar days only)', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29')
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26')
  })

  it('refuses a string that is not a date', () => {
    expect(() => addDays('2026-02-30', 1)).toThrow(RangeError)
  })
})

describe('weekStart', () => {
  it('is the Monday of the week (ADR-0022)', () => {
    expect(weekStart('2026-11-02')).toBe('2026-11-02') // Monday
    expect(weekStart('2026-11-05')).toBe('2026-11-02') // Thursday
    expect(weekStart('2026-11-08')).toBe('2026-11-02') // Sunday belongs to the week before it
    expect(weekStart('2026-11-09')).toBe('2026-11-09')
  })

  it('crosses a year boundary', () => {
    expect(weekStart('2027-01-01')).toBe('2026-12-28') // Friday
  })
})

describe('ranges', () => {
  it('gives Monday to Sunday', () => {
    expect(weekRange('2026-12-02')).toEqual({ from: '2026-11-30', to: '2026-12-06' })
  })

  it('gives the whole month, leap years included', () => {
    expect(monthStart('2026-12-02')).toBe('2026-12-01')
    expect(monthEnd('2026-12-02')).toBe('2026-12-31')
    expect(monthRange('2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(monthRange('2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(monthEnd('2026-04-15')).toBe('2026-04-30')
  })
})
