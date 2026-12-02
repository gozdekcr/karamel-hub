import type { TFunction } from 'i18next'
import type { Streak } from '@/data/stats/statsSchemas'
import { STREAK_DAY_MINUTES } from '@/domain/stats/streakRing'

// Home texts that depend on values, kept pure so Vitest can check them in both languages.

/**
 * The streak badge next to the greeting (task 038-v2): the current streak, or, at 0, an
 * encouraging line instead of a negative one; the longest streak when it is above 0.
 */
export function streakBadgeText(t: TFunction<'home'>, streak: Streak): { main: string; longest: string | null } {
  return {
    main:
      streak.current > 0
        ? t('badge.current', { count: streak.current })
        : t('badge.start', { minutes: STREAK_DAY_MINUTES }),
    longest: streak.longest > 0 ? t('badge.longest', { count: streak.longest }) : null,
  }
}
