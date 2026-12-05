import '@/data/zodConfig'
import { z } from 'zod'
import { isIsoDate, type IsoDate } from '@/domain/stats/calendarDate'
import type { CourseRow } from '@/domain/stats/live'
import type { DayMinutes } from '@/domain/stats/totals'
import type { TodayWindow } from '@/domain/stats/today'
import { timestamp } from '@/data/timer/timerSchemas'

// Results of the P2-01 functions (DATABASE.md §5.7, ADR-0036), turned into the domain's
// shapes. A function that "returns table" comes back from PostgREST as an array of rows.

const isoDate = z.string().refine(isIsoDate, { message: 'invalid date' })
const count = z.number().int().nonnegative()

export type DailyMinutes = DayMinutes & { studySeconds: number }

export const dailyMinutesSchema = z
  .array(z.object({ day: isoDate, study_seconds: count, minutes: count }))
  .transform((rows): DailyMinutes[] =>
    rows.map((row) => ({ day: row.day, studySeconds: row.study_seconds, minutes: row.minutes })),
  )

/** One row of get_course_minutes (P2-04); courseId null = "No course" (always last). */
export type CourseMinutes = CourseRow

export const courseMinutesSchema = z
  .array(
    z.object({
      course_id: z.string().nullable(),
      course_name: z.string().nullable(),
      archived: z.boolean(),
      // bigint in SQL; PostgREST sends it as a JSON number (it fits easily).
      study_seconds: count,
      minutes: count,
    }),
  )
  .transform((rows): CourseMinutes[] =>
    rows.map((row) => ({
      courseId: row.course_id,
      name: row.course_name,
      archived: row.archived,
      studySeconds: row.study_seconds,
      minutes: row.minutes,
    })),
  )

/**
 * The Statistics screen's URL (task 037-v2, D1): `?view=week|month&from=YYYY-MM-DD`. Route
 * params are validated with Zod (ADR-0015); a bad or missing value falls back to the week
 * view and today, instead of an error.
 */
export const statsRangeParamsSchema = z.object({
  view: z.enum(['week', 'month']).catch('week'),
  from: isoDate.nullable().catch(null),
})
export type StatsRangeParams = z.output<typeof statsRangeParamsSchema>

export type Streak = { current: number; longest: number }

export const streakSchema = z
  .array(z.object({ current_streak: count, longest_streak: count }))
  .length(1)
  .transform((rows): Streak => ({
    current: rows[0]!.current_streak,
    longest: rows[0]!.longest_streak,
  }))

export type Today = TodayWindow & { day: IsoDate; timezone: string }

export const todaySchema = z
  .array(
    z.object({
      day: isoDate,
      day_started_at: timestamp,
      day_ends_at: timestamp,
      study_seconds: count,
      timezone: z.string().min(1),
    }),
  )
  .length(1)
  .transform((rows): Today => {
    const row = rows[0]!
    return {
      day: row.day,
      dayStartedAt: row.day_started_at,
      dayEndsAt: row.day_ends_at,
      studySeconds: row.study_seconds,
      timezone: row.timezone,
    }
  })
