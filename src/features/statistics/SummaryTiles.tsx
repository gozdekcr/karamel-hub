import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { GoalCount } from '@/domain/stats/goalProgress'
import { Card } from '@/shared/ui/Card'
import styles from './StatisticsPage.module.css'
import { useStatsFormat } from './format'
import type { ReadyStatistics } from './useStatistics'

// Four tiles (UI_UX.md §2.4): total, daily average (D9), daily goal and weekly goal (D8,
// D11). A tile without a goal links to Settings (UI_UX.md §4).
export function SummaryTiles({ stats }: { stats: ReadyStatistics }) {
  const { t } = useTranslation('statistics')
  const format = useStatsFormat()
  const week = stats.range.view === 'week'

  const counted = (count: GoalCount, key: 'tiles.daysMet' | 'tiles.weeksMet') =>
    count.counted === 0 ? t('tiles.nothingCounted') : t(key, { met: count.met, counted: count.counted, count: count.counted })

  // Second line of the weekly tile (task 037-v5): "4 h 36 min left", "✓ met" or "not met".
  const status = stats.weekStatus
  const weekLine = status && (
    <p className={styles.tileStatus}>
      {status.kind === 'met'
        ? t('tiles.weekMet')
        : status.kind === 'missed'
          ? t('tiles.weekMissed')
          : t('tiles.weekLeft', { time: format.duration(status.minutes) })}
    </p>
  )

  const noGoal = (
    <>
      <p className={styles.tileValue}>{t('tiles.noGoal')}</p>
      <Link to="/settings" className={styles.tileLink}>
        {t('tiles.setGoal')}
      </Link>
    </>
  )

  return (
    <div className={styles.tiles}>
      <Card title={t('tiles.total')}>
        <p className={styles.tileValue}>{format.duration(stats.total)}</p>
      </Card>
      <Card title={t('tiles.average')}>
        <p className={styles.tileValue}>{format.duration(stats.average)}</p>
        <p className={styles.tileNote}>{t('tiles.averageNote', { count: stats.startedDays })}</p>
      </Card>
      <Card title={t('tiles.dailyGoal')}>
        {stats.dailyGoal === null || stats.dailyCount === null ? (
          noGoal
        ) : (
          <>
            <p className={styles.tileValue}>{counted(stats.dailyCount, 'tiles.daysMet')}</p>
            <p className={styles.tileNote}>{t('tiles.goalEach', { goal: format.duration(stats.dailyGoal) })}</p>
          </>
        )}
      </Card>
      <Card title={t('tiles.weeklyGoal')}>
        {stats.weeklyGoal === null || stats.weeklyCount === null ? (
          noGoal
        ) : week ? (
          <>
            <p className={styles.tileValue}>
              {t('tiles.goalOf', { done: format.duration(stats.total), goal: format.duration(stats.weeklyGoal) })}
            </p>
            {weekLine}
          </>
        ) : (
          <>
            <p className={styles.tileValue}>{counted(stats.weeklyCount, 'tiles.weeksMet')}</p>
            {weekLine}
            <p className={styles.tileNote}>{t('tiles.goalEach', { goal: format.duration(stats.weeklyGoal) })}</p>
          </>
        )}
      </Card>
    </div>
  )
}
