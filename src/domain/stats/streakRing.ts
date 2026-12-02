// The Home streak ring (UI_UX.md §2.2, #70, K3): it fills with today's study time toward
// the minutes that count a day, and shows a ✓ once they are reached. Display only: the
// streak number itself comes from the database (get_streak, ADR-0024).

/**
 * Minutes that count a day for the streak (ADR-0022), **repeated here for display only**.
 * The rule that counts is in SQL: `private.streak`, the check `v_day.minutes >= 25` in
 * supabase/migrations/20261202154029_daily_minutes_and_streak.sql (DATABASE.md §5.7, §7).
 * Change both together.
 */
export const STREAK_DAY_MINUTES = 25

export type StreakDayProgress = {
  /** 0 … 1 toward STREAK_DAY_MINUTES. */
  progress: number
  /** Today already counts (the ring's ✓). */
  counted: boolean
}

export function streakDayProgress(todayMinutes: number): StreakDayProgress {
  const minutes = Math.max(0, todayMinutes)
  return {
    progress: Math.min(1, minutes / STREAK_DAY_MINUTES),
    counted: minutes >= STREAK_DAY_MINUTES,
  }
}
