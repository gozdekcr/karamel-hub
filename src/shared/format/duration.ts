import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { fromMinutes } from '@/domain/goals/goalTime'

// Study durations as text, shared by Home and Statistics (task 038-v2): "2 h 15 min" /
// "2 sa 15 dk", "45 min", "3 h". The words come from the common namespace (ADR-0010).

export function formatDuration(t: TFunction<'common'>, minutes: number): string {
  const { hours, minutes: rest } = fromMinutes(minutes)
  if (hours === 0) return t('duration.minutes', { minutes: rest })
  if (rest === 0) return t('duration.hours', { hours })
  return t('duration.hoursMinutes', { hours, minutes: rest })
}

/** formatDuration in the current language. */
export function useDuration(): (minutes: number) => string {
  const { t } = useTranslation('common')
  return (minutes) => formatDuration(t, minutes)
}
