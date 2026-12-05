import { useSearchParams } from 'react-router'
import { statsRangeParamsSchema } from '@/data/stats/statsSchemas'
import type { DateRange, IsoDate } from '@/domain/stats/calendarDate'
import {
  isCurrentRange,
  isFutureRange,
  rangeOf,
  shiftRange,
  type StatsView,
} from '@/domain/stats/statsRange'

// The shown range lives in the URL (task 037-v2, D1), so a reload and the back button keep
// it: `?view=week|month&from=YYYY-MM-DD`. A bad value falls back to the current week; a date
// inside a week or month is moved to its start; a future range shows the current one.
// Shared by Statistics and the room page's time card (moved from features/statistics in task
// 057, Q5 (a)).

export type ShownRange = {
  view: StatsView
  range: DateRange
  /** The range contains today: "›" is disabled, no "This week/month" button. */
  current: boolean
  go: (steps: number) => void
  setView: (view: StatsView) => void
  goToCurrent: () => void
}

export function useRangeParams(today: IsoDate | null): ShownRange | null {
  const [params, setParams] = useSearchParams()
  if (today === null) return null
  const parsed = statsRangeParamsSchema.parse({ view: params.get('view'), from: params.get('from') })
  const view = parsed.view
  let range = rangeOf(view, parsed.from ?? today)
  if (isFutureRange(range, today)) range = rangeOf(view, today)
  const current = isCurrentRange(range, today)

  const show = (nextView: StatsView, next: DateRange | null) =>
    setParams(next ? { view: nextView, from: next.from } : { view: nextView })

  return {
    view,
    range,
    current,
    go: (steps) => {
      const next = shiftRange(view, range, steps)
      show(view, isCurrentRange(next, today) ? null : next)
    },
    // The other view around the same days: today for the current range, else its first day.
    setView: (nextView) => {
      if (nextView === view) return
      const next = rangeOf(nextView, current ? today : range.from)
      show(nextView, isCurrentRange(next, today) ? null : next)
    },
    goToCurrent: () => show(view, null),
  }
}
