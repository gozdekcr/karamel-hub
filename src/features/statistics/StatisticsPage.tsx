import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HistorySession } from '@/data/sessions/sessionsSchemas'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Page } from '@/shared/ui/Page'
import { RangeBar } from '@/shared/ui/RangeBar'
import { CourseList } from './CourseList'
import { DailyBarChart } from './DailyBarChart'
import { DeleteSessionDialog } from './DeleteSessionDialog'
import { SessionDialog } from './SessionDialog'
import { SessionHistory } from './SessionHistory'
import styles from './StatisticsPage.module.css'
import { SummaryTiles } from './SummaryTiles'
import { useStatistics } from './useStatistics'

// Statistics (P2-04; UI_UX.md §2.4, decisions D1–D11 of task 037): the range bar, four
// summary tiles, the daily bar chart and the per-course list; under them the session history
// (card E, P2-07, task 044) with its add/edit form and delete confirmation.

type Open =
  | { kind: 'add' }
  | { kind: 'edit'; session: HistorySession }
  | { kind: 'delete'; session: HistorySession }
  | null

export function StatisticsPage() {
  const { t } = useTranslation('statistics')
  const stats = useStatistics()
  const [open, setOpen] = useState<Open>(null)
  const close = () => setOpen(null)
  const add = () => setOpen({ kind: 'add' })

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
            onAddSession={add}
          />
          <CourseList rows={stats.courses} neverStudied={stats.neverStudied} />
          <SessionHistory
            range={stats.range.range}
            onAdd={add}
            onEdit={(session) => setOpen({ kind: 'edit', session })}
            onDelete={(session) => setOpen({ kind: 'delete', session })}
          />
        </div>
        {open?.kind === 'add' && <SessionDialog session={null} onClose={close} />}
        {open?.kind === 'edit' && <SessionDialog session={open.session} onClose={close} />}
        {open?.kind === 'delete' && <DeleteSessionDialog session={open.session} onClose={close} />}
      </>
    )
  }

  return <Page title={t('title')}>{content}</Page>
}
