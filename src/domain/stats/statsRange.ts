import {
  addDays,
  addMonths,
  monthRange,
  weekRange,
  weekStart,
  type DateRange,
  type IsoDate,
} from './calendarDate'

// The range of the Statistics screen (UI_UX.md §2.4, task 037-v2 D1): a Monday–Sunday week
// (ADR-0022) or a calendar month. "Today" is the user's day from SQL (get_today), so no
// timezone arithmetic happens here.

export type StatsView = 'week' | 'month'

/** The week or month that contains `day`. */
export function rangeOf(view: StatsView, day: IsoDate): DateRange {
  return view === 'week' ? weekRange(day) : monthRange(day)
}

/** The range `steps` weeks or months before (negative) or after (positive) `range`. */
export function shiftRange(view: StatsView, range: DateRange, steps: number): DateRange {
  return view === 'week'
    ? weekRange(addDays(range.from, 7 * steps))
    : monthRange(addMonths(range.from, steps))
}

/** The range contains today: "›" is disabled and no "This week/month" button is shown. */
export function isCurrentRange(range: DateRange, today: IsoDate): boolean {
  return range.from <= today && today <= range.to
}

/** A range after today's: the URL asked for the future, so the screen shows today's. */
export function isFutureRange(range: DateRange, today: IsoDate): boolean {
  return range.from > today
}

/**
 * The days to load: the range itself, widened to whole Monday–Sunday weeks, so that the
 * weekly goal of a month view can count the full weeks touching the month (D8). For a week
 * view this is the week itself. At most 6 weeks (42 days).
 */
export function dataRange(range: DateRange): DateRange {
  return { from: weekStart(range.from), to: addDays(weekStart(range.to), 6) }
}

/** The Monday–Sunday weeks that touch the range, oldest first. */
export function weeksOf(range: DateRange): DateRange[] {
  const weeks: DateRange[] = []
  for (let monday = weekStart(range.from); monday <= range.to; monday = addDays(monday, 7)) {
    weeks.push(weekRange(monday))
  }
  return weeks
}
