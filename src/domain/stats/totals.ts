import { monthStart, weekStart, type DateRange, type IsoDate } from './calendarDate'

// Week and month totals are sums of the daily minutes that SQL computed (ADR-0036,
// DATABASE.md §7). TypeScript never splits sessions at midnight itself.

export type DayMinutes = { day: IsoDate; minutes: number }

export type PeriodMinutes = { start: IsoDate; minutes: number }

/** Minutes of the days inside the range, both ends included. */
export function sumMinutes(days: readonly DayMinutes[], range: DateRange): number {
  return days.reduce(
    (sum, d) => (d.day >= range.from && d.day <= range.to ? sum + d.minutes : sum),
    0,
  )
}

function groupBy(days: readonly DayMinutes[], key: (day: IsoDate) => IsoDate): PeriodMinutes[] {
  const totals = new Map<IsoDate, number>()
  for (const d of days) {
    const start = key(d.day)
    totals.set(start, (totals.get(start) ?? 0) + d.minutes)
  }
  return [...totals]
    .map(([start, minutes]) => ({ start, minutes }))
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))
}

/** One total per calendar week (Monday), oldest first. */
export function weeklyTotals(days: readonly DayMinutes[]): PeriodMinutes[] {
  return groupBy(days, weekStart)
}

/** One total per month (its first day), oldest first. */
export function monthlyTotals(days: readonly DayMinutes[]): PeriodMinutes[] {
  return groupBy(days, monthStart)
}
