import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Page } from '@/shared/ui/Page'
import { CourseList } from './CourseList'
import { DailyBarChart } from './DailyBarChart'
import { RangeBar } from './RangeBar'
import styles from './StatisticsPage.module.css'
import { SummaryTiles } from './SummaryTiles'
import { useStatistics } from './useStatistics'

// Statistics (P2-04; UI_UX.md §2.4, decisions D1–D11 of task 037): the range bar, four
// summary tiles, the daily bar chart and the per-course list. The session history comes
// under them in P2-07 (not shown before, K5).
export function StatisticsPage() {
  const { t } = useTranslation('statistics')
  const stats = useStatistics()

  let content
  if (stats.state === 'failed') {
    content = (
      <Card>
        <p role="alert">{t('loadFailed')}</p>
        <div>
          <Button variant="secondary" onClick={stats.retry}>
            {t('retry')}
          </Button>
        </div>
      </Card>
    )
  } else if (stats.state === 'loading') {
    content = (
      <Card>
        <p role="status">{t('loading')}</p>
      </Card>
    )
  } else {
    content = (
      <>
        <RangeBar range={stats.range} />
        <SummaryTiles stats={stats} />
        <div className={styles.grid}>
          <DailyBarChart
            days={stats.days}
            range={stats.range.range}
            view={stats.range.view}
            today={stats.today}
            goal={stats.dailyGoal}
            neverStudied={stats.neverStudied}
          />
          <CourseList rows={stats.courses} neverStudied={stats.neverStudied} />
        </div>
      </>
    )
  }

  return <Page title={t('title')}>{content}</Page>
}
