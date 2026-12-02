import { describe, expect, it } from 'vitest'
import { homeDataRange, monthCalendar, moveInMonth, toneDots } from './monthCalendar'
import type { DayMinutes } from './totals'

const day = (d: string, minutes: number): DayMinutes => ({ day: d, minutes })

describe('monthCalendar (task 038-v2)', () => {
  it('starts on Monday: November 2026 begins on a Sunday, so six blanks first', () => {
    const cal = monthCalendar([], '2026-11-15')
    expect(cal.month).toBe('2026-11-01')
    expect(cal.leadingBlanks).toBe(6)
    expect(cal.weeks).toHaveLength(6)
    expect(cal.weeks[0]!.slice(0, 6)).toEqual([null, null, null, null, null, null])
    expect(cal.weeks[0]![6]!.day).toBe('2026-11-01')
    expect(cal.weeks[1]![0]!.day).toBe('2026-11-02') // a Monday
    // 6 + 30 days = 36 cells, padded to 42 with blanks at the end.
    expect(cal.weeks[5]!.filter((c) => c !== null).map((c) => c!.day)).toEqual(['2026-11-30'])
  })

  it('a month starting on Monday has no blanks: February 2027, exactly four weeks', () => {
    const cal = monthCalendar([], '2027-02-10')
    expect(cal.leadingBlanks).toBe(0)
    expect(cal.weeks).toHaveLength(4)
    expect(cal.weeks[0]![0]!.day).toBe('2027-02-01')
    expect(cal.weeks[3]![6]!.day).toBe('2027-02-28')
  })

  it('December 2026 starts on a Tuesday: one blank, 31 days', () => {
    const cal = monthCalendar([], '2026-12-03')
    expect(cal.leadingBlanks).toBe(1)
    expect(cal.weeks.flat().filter((c) => c !== null)).toHaveLength(31)
  })

  it('gives each day its minutes, tone and dots; today is marked; days outside the month are ignored', () => {
    const days = [
      day('2026-11-30', 500), // the week before, outside the month
      day('2026-12-01', 29),
      day('2026-12-02', 30),
      day('2026-12-03', 120),
    ]
    const cells = monthCalendar(days, '2026-12-03').weeks.flat().filter((c) => c !== null)
    expect(cells[0]).toEqual({
      day: '2026-12-01',
      minutes: 29,
      tone: 'tone1',
      dots: 1,
      isToday: false,
      isFuture: false,
    })
    expect(cells[1]!.dots).toBe(2)
    expect(cells[2]).toMatchObject({ day: '2026-12-03', minutes: 120, dots: 4, isToday: true })
    expect(cells.filter((c) => c.isToday)).toHaveLength(1)
  })

  it('future days have no minutes and no dots, even if a value is given', () => {
    const cells = monthCalendar([day('2026-12-04', 90)], '2026-12-03').weeks.flat()
    const future = cells.find((c) => c?.day === '2026-12-04')!
    expect(future).toMatchObject({ minutes: 0, dots: 0, tone: 'none', isFuture: true, isToday: false })
  })
})

describe('homeDataRange', () => {
  it('covers the month and the current week, also where the week leaves the month', () => {
    // Tue 1 Dec: the week starts on Mon 30 Nov.
    expect(homeDataRange('2026-12-01')).toEqual({ from: '2026-11-30', to: '2026-12-31' })
    // Thu 31 Dec: the week ends on Sun 3 Jan.
    expect(homeDataRange('2026-12-31')).toEqual({ from: '2026-12-01', to: '2027-01-03' })
    // Mid-month: just the month.
    expect(homeDataRange('2026-12-16')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })
})

describe('toneDots', () => {
  it('maps the four tones to 1–4 dots and no study to none', () => {
    expect(toneDots('none')).toBe(0)
    expect(toneDots('tone1')).toBe(1)
    expect(toneDots('tone2')).toBe(2)
    expect(toneDots('tone3')).toBe(3)
    expect(toneDots('tone4')).toBe(4)
  })
})

describe('moveInMonth (arrow keys)', () => {
  it('moves by days and weeks', () => {
    expect(moveInMonth('2026-12-10', 1)).toBe('2026-12-11')
    expect(moveInMonth('2026-12-10', -7)).toBe('2026-12-03')
  })

  it('stays inside the month', () => {
    expect(moveInMonth('2026-12-03', -7)).toBe('2026-12-01')
    expect(moveInMonth('2026-12-31', 1)).toBe('2026-12-31')
    expect(moveInMonth('2026-12-28', 7)).toBe('2026-12-31')
  })
})
