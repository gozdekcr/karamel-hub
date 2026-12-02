import { z } from 'zod'
import { isIsoDate, type IsoDate } from '@/domain/stats/calendarDate'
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
