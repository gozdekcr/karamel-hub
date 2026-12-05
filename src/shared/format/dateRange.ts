import { useTranslation } from 'react-i18next'
import type { DateRange } from '@/domain/stats/calendarDate'
import type { StatsView } from '@/domain/stats/statsRange'

// A week or month as text ("November 2026", "23–29 November 2026"), shared by Statistics and
// the room page (task 057; moved from features/statistics/format.ts). Days are calendar days
// from SQL, formatted as UTC midnights: no timezone shift can change the day.

function utc(day: string): Date {
  return new Date(`${day}T00:00:00Z`)
}

export function formatRangeLabel(locale: string, range: DateRange, view: StatsView): string {
  if (view === 'month') {
    return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(range.from))
  }
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).formatRange(
    utc(range.from),
    utc(range.to),
  )
}

/** formatRangeLabel in the current language. */
export function useRangeLabel(): (range: DateRange, view: StatsView) => string {
  const { i18n } = useTranslation()
  return (range, view) => formatRangeLabel(i18n.language, range, view)
}
