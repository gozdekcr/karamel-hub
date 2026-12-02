import { daysOf, type DateRange, type IsoDate } from './calendarDate'
import { weeksOf } from './statsRange'
import { sumMinutes, type DayMinutes } from './totals'

// Goal tiles of the Statistics screen (UI_UX.md §2.4). Past days and weeks use the current
// goal (ADR-0025). D11 (task 037-v4): today and the current week have not ended yet, so
// they count only once their goal is met (in both the numerator and the denominator); not
// met yet, they are left out, like "today is not missed until it ends" for the streak.
// Future days and weeks are never counted.

/** "Met on `met` of `counted` days" or "in `met` of `counted` weeks". */
export type GoalCount = { met: number; counted: number }

function count(
  periods: readonly { minutes: number; ended: boolean }[],
  goal: number,
): GoalCount {
  let met = 0
  let counted = 0
  for (const period of periods) {
    const reached = period.minutes >= goal
    if (reached) {
      met += 1
      counted += 1
    } else if (period.ended) {
      counted += 1
    }
  }
  return { met, counted }
}

/**
 * One week's weekly goal, for the second line of the weekly goal tile (task 037-v5): met
 * ("✓ met"), the current week not met yet (the minutes left), or a past week not met. null
 * without a goal or for a week that has not started.
 */
export type WeekGoalStatus = { kind: 'met' } | { kind: 'left'; minutes: number } | { kind: 'missed' }

export function weekGoalStatus(
  days: readonly DayMinutes[],
  week: DateRange,
  goal: number | null,
  today: IsoDate,
): WeekGoalStatus | null {
  if (goal === null || !(goal > 0) || week.from > today) return null
  const minutes = sumMinutes(days, week)
  if (minutes >= goal) return { kind: 'met' }
  return week.to < today ? { kind: 'missed' } : { kind: 'left', minutes: goal - minutes }
}

/** Days of the range that met the daily goal; null without a goal. */
export function dailyGoalCount(
  days: readonly DayMinutes[],
  range: DateRange,
  goal: number | null,
  today: IsoDate,
): GoalCount | null {
  if (goal === null || !(goal > 0)) return null
  const minutesOf = new Map(days.map((d) => [d.day, d.minutes]))
  const periods = daysOf(range)
    .filter((day) => day <= today)
    .map((day) => ({ minutes: minutesOf.get(day) ?? 0, ended: day < today }))
  return count(periods, goal)
}

/**
 * Monday–Sunday weeks touching the range that met the weekly goal (D8: full weeks, so
 * `days` must cover them, see dataRange); null without a goal.
 */
export function weeklyGoalCount(
  days: readonly DayMinutes[],
  range: DateRange,
  goal: number | null,
  today: IsoDate,
): GoalCount | null {
  if (goal === null || !(goal > 0)) return null
  const periods = weeksOf(range)
    .filter((week) => week.from <= today)
    .map((week) => ({ minutes: sumMinutes(days, week), ended: week.to < today }))
  return count(periods, goal)
}
