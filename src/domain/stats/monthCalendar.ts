import {
  addDays,
  dayCount,
  daysOf,
  monthRange,
  weekRange,
  weekStart,
  type DateRange,
  type IsoDate,
} from './calendarDate'
import { calendarTone, type CalendarTone } from './calendarTone'
import type { DayMinutes } from './totals'

// The Home study calendar (UI_UX.md §2.2, task 038-v2): the month of `today` in weeks from
// Monday to Sunday (ADR-0022), each day with its minutes, its tone (§6.2) and the number of
// dots under it (1–4), so the tone does not depend on colour alone.

export type CalendarDay = {
  day: IsoDate
  minutes: number
  tone: CalendarTone
  /** 0 = no study; 1–4 = the tone step, drawn as that many dots. */
  dots: 0 | 1 | 2 | 3 | 4
  isToday: boolean
  /** After today: no minutes yet, no dots. */
  isFuture: boolean
}

export type MonthCalendar = {
  month: IsoDate
  /** Empty cells before the 1st, so that it falls under its weekday (Monday = 0 blanks). */
  leadingBlanks: number
  /** The days of the month as rows of 7 cells; null = a blank cell. */
  weeks: (CalendarDay | null)[][]
}

const DOTS: Record<CalendarTone, CalendarDay['dots']> = {
  none: 0,
  tone1: 1,
  tone2: 2,
  tone3: 3,
  tone4: 4,
}

export function toneDots(tone: CalendarTone): CalendarDay['dots'] {
  return DOTS[tone]
}

export function monthCalendar(days: readonly DayMinutes[], today: IsoDate): MonthCalendar {
  const range = monthRange(today)
  const minutesOf = new Map(days.map((d) => [d.day, d.minutes]))
  const leadingBlanks = dayCount(weekStart(range.from), range.from) - 1
  const cells: (CalendarDay | null)[] = Array.from({ length: leadingBlanks }, () => null)
  for (const day of daysOf(range)) {
    const isFuture = day > today
    const minutes = isFuture ? 0 : Math.max(0, minutesOf.get(day) ?? 0)
    const tone = calendarTone(minutes)
    cells.push({ day, minutes, tone, dots: toneDots(tone), isToday: day === today, isFuture })
  }
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (CalendarDay | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return { month: range.from, leadingBlanks, weeks }
}

/**
 * The days Home loads in one get_daily_minutes call: this week (weekly ring) and this month
 * (calendar) together; a week can reach into the next or previous month. At most 37 days.
 */
export function homeDataRange(today: IsoDate): DateRange {
  const week = weekRange(today)
  const month = monthRange(today)
  return {
    from: week.from < month.from ? week.from : month.from,
    to: week.to > month.to ? week.to : month.to,
  }
}

/**
 * Keyboard movement in the calendar grid (one Tab stop, arrows move): the day `step` days
 * away, kept inside the month. Left/Right = ±1, Up/Down = ±7.
 */
export function moveInMonth(day: IsoDate, step: number): IsoDate {
  const range = monthRange(day)
  const next = addDays(day, step)
  if (next < range.from) return range.from
  if (next > range.to) return range.to
  return next
}
