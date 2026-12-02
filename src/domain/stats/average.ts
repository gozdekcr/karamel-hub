import { dayCount, type DateRange, type IsoDate } from './calendarDate'
import { sumMinutes, type DayMinutes } from './totals'

// Daily average of the Statistics screen (task 037-v2, D9): the range's minutes divided by
// the days of the range that have started up to today, today included. Future days are not
// counted; a past range divides by all its days. Rounded down to whole minutes, like every
// minute value (K2).

/** Days of the range that have started by `today` (today included). */
export function startedDays(range: DateRange, today: IsoDate): number {
  const last = range.to < today ? range.to : today
  return dayCount(range.from, last)
}

export function dailyAverage(days: readonly DayMinutes[], range: DateRange, today: IsoDate): number {
  const started = startedDays(range, today)
  if (started === 0) return 0
  const last = range.to < today ? range.to : today
  return Math.floor(sumMinutes(days, { from: range.from, to: last }) / started)
}
