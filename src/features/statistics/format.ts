import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { fromMinutes } from '@/domain/goals/goalTime'
import type { DateRange, IsoDate } from '@/domain/stats/calendarDate'
import type { StatsView } from '@/domain/stats/statsRange'

// Texts of the Statistics screen: durations from i18n ("2 h 15 min" / "2 sa 15 dk"), dates
// from Intl in the current language (ADR-0010, ADR-0015). Dates are calendar days from SQL,
// so they are formatted as UTC midnights: no timezone shift can change the day.

function utc(day: IsoDate): Date {
  return new Date(`${day}T00:00:00Z`)
}

/** "2 h 15 min" / "2 sa 15 dk", "45 min", "3 h". */
export function formatDuration(t: TFunction<'statistics'>, minutes: number): string {
  const { hours, minutes: rest } = fromMinutes(minutes)
  if (hours === 0) return t('duration.minutes', { minutes: rest })
  if (rest === 0) return t('duration.hours', { hours })
  return t('duration.hoursMinutes', { hours, minutes: rest })
}

/** A y-axis label: a plain "0" at the bottom (task 037-v5), durations above. */
export function formatAxisTick(t: TFunction<'statistics'>, minutes: number): string {
  return minutes === 0 ? '0' : formatDuration(t, minutes)
}

export function useStatsFormat() {
  const { t, i18n } = useTranslation('statistics')
  const locale = i18n.language

  const duration = (minutes: number) => formatDuration(t, minutes)
  const axisTick = (minutes: number) => formatAxisTick(t, minutes)

  function rangeLabel(range: DateRange, view: StatsView): string {
    if (view === 'month') {
      return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        utc(range.from),
      )
    }
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).formatRange(utc(range.from), utc(range.to))
  }

  function weekdayShort(day: IsoDate): string {
    return new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(utc(day))
  }

  function dayOfMonth(day: IsoDate): string {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', timeZone: 'UTC' }).format(utc(day))
  }

  function dayLong(day: IsoDate): string {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    }).format(utc(day))
  }

  return { duration, axisTick, rangeLabel, weekdayShort, dayOfMonth, dayLong }
}
