import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import type { DateRange, IsoDate } from '@/domain/stats/calendarDate'
import type { StatsView } from '@/domain/stats/statsRange'
import { formatDuration } from '@/shared/format/duration'

// Texts of the Statistics screen: durations from shared/format (common namespace, task
// 038-v2), dates from Intl in the current language (ADR-0010, ADR-0015). Dates are calendar
// days from SQL, so they are formatted as UTC midnights: no timezone shift can change the day.

function utc(day: IsoDate): Date {
  return new Date(`${day}T00:00:00Z`)
}

/** A y-axis label: a plain "0" at the bottom (task 037-v5), durations above. */
export function formatAxisTick(t: TFunction<'common'>, minutes: number): string {
  return minutes === 0 ? '0' : formatDuration(t, minutes)
}

export function useStatsFormat() {
  const { t, i18n } = useTranslation('common')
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

  /** A history row's day, e.g. "Mon, Nov 2" / "2 Kas Pzt" (task 044). */
  function dayShort(day: IsoDate): string {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(utc(day))
  }

  return { duration, axisTick, rangeLabel, weekdayShort, dayOfMonth, dayLong, dayShort }
}
