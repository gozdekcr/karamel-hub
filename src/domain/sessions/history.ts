import { dayCount, isIsoDate, type IsoDate } from '@/domain/stats/calendarDate'

// Session history (P2-07; UI_UX.md §2.4, task 044). Local times are wall-clock values in the
// user's saved timezone, written and read by SQL (get_sessions, *_local functions; ADR-0036,
// task 044-v2). These helpers only cut and compare the text: they never turn a local time into
// an instant, so no timezone arithmetic happens here.

/** A wall-clock time, 'YYYY-MM-DDTHH:mm' (the value of <input type="datetime-local">). */
export type LocalDateTime = string

const LOCAL = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)$/
// PostgREST sends `timestamp without time zone` as 'YYYY-MM-DDTHH:mm:ss' (seconds optional,
// fractions possible).
const FROM_DATABASE = /^(\d{4}-\d{2}-\d{2})[T ]([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/

export function isLocalDateTime(value: string): boolean {
  const match = LOCAL.exec(value)
  return match !== null && isIsoDate(match[1]!)
}

/** A database local timestamp as a form value (minutes; seconds dropped), or null. */
export function toLocalDateTime(value: string): LocalDateTime | null {
  const match = FROM_DATABASE.exec(value)
  if (!match || !isIsoDate(match[1]!)) return null
  return `${match[1]}T${match[2]}:${match[3]}`
}

export function localDay(value: LocalDateTime): IsoDate {
  return value.slice(0, 10)
}

/** 'HH:mm'. */
export function localClock(value: LocalDateTime): string {
  return value.slice(11, 16)
}

/** How many calendar days after the start's day the end falls (0 on the same day). */
export function endDayOffset(start: LocalDateTime, end: LocalDateTime): number {
  return dayCount(localDay(start), localDay(end)) - 1
}

export type TimesProblem = 'startRequired' | 'endRequired' | 'endNotAfterStart'

// When the clocks go back, a wall-clock end up to this much before the start can still be a
// valid session (the database takes the end's second occurrence, task 044-v2). Such cases are
// left to the database, which answers invalid_session_time when they are not valid.
const FOLD_MINUTES = 60

function minutesOf(value: LocalDateTime): number {
  const days = dayCount('1970-01-01', localDay(value)) - 1
  const [hours, minutes] = localClock(value).split(':').map(Number)
  return days * 1440 + hours! * 60 + minutes!
}

/**
 * The form's own check before saving (UI_UX.md §5): both times given, and the end after the
 * start. The future, overlaps and times that do not exist are the database's checks.
 */
export function checkTimes(start: string, end: string): TimesProblem | null {
  if (!isLocalDateTime(start)) return 'startRequired'
  if (!isLocalDateTime(end)) return 'endRequired'
  const difference = minutesOf(end) - minutesOf(start)
  if (difference > 0) return null
  // Equal or earlier on the wall clock: only a possible fold (same day, within an hour) goes on.
  if (localDay(start) === localDay(end) && difference > -FOLD_MINUTES && difference !== 0) return null
  return 'endNotAfterStart'
}

/** Rows per page of the history list; one more is fetched to know whether more exist. */
export const PAGE_SIZE = 20

export type Page<Row> = { rows: Row[]; nextBefore: string | null }

/**
 * Cuts a fetched page (PAGE_SIZE + 1 rows, newest first) into the rows to show and the key of
 * the next page: the start of the last shown row (get_sessions' p_before).
 */
export function cutPage<Row extends { startedAt: string }>(fetched: readonly Row[]): Page<Row> {
  const rows = fetched.slice(0, PAGE_SIZE)
  const more = fetched.length > PAGE_SIZE
  return { rows, nextBefore: more ? rows[rows.length - 1]!.startedAt : null }
}

/** K9: the form names the saved timezone; it warns when the browser's is another one. */
export function browserZoneDiffers(saved: string, browser: string | undefined): boolean {
  return browser !== undefined && browser !== '' && browser !== saved
}
