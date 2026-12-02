// Calendar dates as the database returns them: 'YYYY-MM-DD' in the user's timezone
// (get_daily_minutes, get_today; ADR-0036). These helpers only count calendar days: they
// never turn a date into an instant, so no timezone is involved. Date.UTC is used as a
// plain day counter. Weeks start on Monday in every language (ADR-0022).

/** A calendar date, 'YYYY-MM-DD'. ISO dates sort correctly as strings. */
export type IsoDate = string

export type DateRange = { from: IsoDate; to: IsoDate }

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 86_400_000

function parts(day: IsoDate): [number, number, number] | null {
  const match = ISO_DATE.exec(day)
  if (!match) return null
  const [year, month, date] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const check = new Date(Date.UTC(year, month - 1, date))
  // Rejects dates such as 2026-02-30 that Date.UTC would roll over.
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== date) {
    return null
  }
  return [year, month, date]
}

export function isIsoDate(value: string): boolean {
  return parts(value) !== null
}

function dayNumber(day: IsoDate): number {
  const p = parts(day)
  if (!p) throw new RangeError(`not a calendar date: ${day}`)
  return Date.UTC(p[0], p[1] - 1, p[2]) / DAY_MS
}

function fromDayNumber(n: number): IsoDate {
  return new Date(n * DAY_MS).toISOString().slice(0, 10)
}

export function addDays(day: IsoDate, days: number): IsoDate {
  return fromDayNumber(dayNumber(day) + days)
}

/** Number of days from `from` to `to`, both included; 0 when `to` is before `from`. */
export function dayCount(from: IsoDate, to: IsoDate): number {
  return Math.max(0, dayNumber(to) - dayNumber(from) + 1)
}

/** Every day from `from` to `to`, both included. */
export function daysOf(range: DateRange): IsoDate[] {
  const days: IsoDate[] = []
  for (let n = dayNumber(range.from); n <= dayNumber(range.to); n += 1) days.push(fromDayNumber(n))
  return days
}

/** The first day of the month `months` after (or before, when negative) the day's month. */
export function addMonths(day: IsoDate, months: number): IsoDate {
  const p = parts(day)
  if (!p) throw new RangeError(`not a calendar date: ${day}`)
  return fromDayNumber(Date.UTC(p[0], p[1] - 1 + months, 1) / DAY_MS)
}

/** The Monday of the day's calendar week. */
export function weekStart(day: IsoDate): IsoDate {
  const n = dayNumber(day)
  const weekday = new Date(n * DAY_MS).getUTCDay() // 0 = Sunday
  return fromDayNumber(n - ((weekday + 6) % 7))
}

export function monthStart(day: IsoDate): IsoDate {
  return `${day.slice(0, 7)}-01`
}

export function monthEnd(day: IsoDate): IsoDate {
  const p = parts(day)
  if (!p) throw new RangeError(`not a calendar date: ${day}`)
  return fromDayNumber(Date.UTC(p[0], p[1], 0) / DAY_MS) // day 0 of the next month
}

/** Monday to Sunday of the day's week. */
export function weekRange(day: IsoDate): DateRange {
  const from = weekStart(day)
  return { from, to: addDays(from, 6) }
}

export function monthRange(day: IsoDate): DateRange {
  return { from: monthStart(day), to: monthEnd(day) }
}
