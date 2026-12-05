import { useTranslation } from 'react-i18next'
import type { DateRange } from '@/domain/stats/calendarDate'
import type { StatsView } from '@/domain/stats/statsRange'
import { useRangeLabel } from '@/shared/format/dateRange'
import { Button } from '@/shared/ui/Button'
import styles from './RangeBar.module.css'

/** The shown range and how to move it (data/stats/useRangeParams gives one from the URL). */
export type RangeControl = {
  view: StatsView
  range: DateRange
  current: boolean
  go: (steps: number) => void
  setView: (view: StatsView) => void
  goToCurrent: () => void
}

// Week / Month, previous / next, the range as text and a way back to the current range
// (task 037-v2, D1). The range text is announced politely when it changes. Shared by
// Statistics and the room page's time card (task 057, Q5 (a)).
export function RangeBar({ range }: { range: RangeControl }) {
  const { t } = useTranslation('common')
  const format = { rangeLabel: useRangeLabel() }
  const week = range.view === 'week'
  const views: StatsView[] = ['week', 'month']

  return (
    <div className={styles.rangeBar} role="group" aria-label={t('range.label')}>
      <div className={styles.views} role="group" aria-label={t('range.view')}>
        {views.map((view) => (
          <Button
            key={view}
            variant={range.view === view ? 'primary' : 'secondary'}
            aria-pressed={range.view === view}
            onClick={() => range.setView(view)}
          >
            {t(`range.${view}`)}
          </Button>
        ))}
      </div>
      <div className={styles.stepper}>
        <Button
          variant="secondary"
          aria-label={t(week ? 'range.previousWeek' : 'range.previousMonth')}
          onClick={() => range.go(-1)}
        >
          <span aria-hidden="true" className={styles.arrow}>
            ‹
          </span>
        </Button>
        <p className={styles.rangeLabel} aria-live="polite">
          {format.rangeLabel(range.range, range.view)}
        </p>
        <Button
          variant="secondary"
          aria-label={t(week ? 'range.nextWeek' : 'range.nextMonth')}
          disabled={range.current}
          onClick={() => range.go(1)}
        >
          <span aria-hidden="true" className={styles.arrow}>
            ›
          </span>
        </Button>
      </div>
      {!range.current && (
        <Button variant="ghost" onClick={range.goToCurrent}>
          {t(week ? 'range.thisWeek' : 'range.thisMonth')}
        </Button>
      )}
    </div>
  )
}
