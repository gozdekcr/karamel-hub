import { useTranslation } from 'react-i18next'
import type { HistorySession } from '@/data/sessions/sessionsSchemas'
import { useSessionHistory } from '@/data/sessions/useSessions'
import type { DateRange } from '@/domain/stats/calendarDate'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import styles from './SessionHistory.module.css'
import { useDescribeSession } from './useDescribeSession'

// Card E: the session history (P2-07; UI_UX.md §2.4, task 044-v2). The finished sessions that
// touch the selected range, newest first, 20 per page with "Show more". Times are the saved
// timezone's wall clock, as SQL returns them (K9). Each row: day, times (+N days when the end
// is on a later day), study time, course · task, mode, the manual mark, Edit and Delete.

type Props = {
  range: DateRange
  onAdd: () => void
  onEdit: (session: HistorySession) => void
  onDelete: (session: HistorySession) => void
}

export function SessionHistory({ range, onAdd, onEdit, onDelete }: Props) {
  const { t } = useTranslation('statistics')
  const history = useSessionHistory(range)
  const rows = history.data?.pages.flatMap((page) => page.rows) ?? []
  const describe = useDescribeSession()

  let body
  if (history.isError && rows.length === 0) {
    body = (
      <>
        <p role="alert">{t('history.loadFailed')}</p>
        <div>
          <Button variant="secondary" onClick={() => void history.refetch()}>
            {t('retry')}
          </Button>
        </div>
      </>
    )
  } else if (history.isPending) {
    body = <p role="status">{t('history.loading')}</p>
  } else if (rows.length === 0) {
    body = <p className={styles.note}>{t('history.empty')}</p>
  } else {
    body = (
      <>
        <ul className={styles.list}>
          {rows.map((session) => {
            const text = describe(session)
            return (
              <li key={session.id} className={styles.row}>
                <div className={styles.when}>
                  <span className={styles.day}>{text.day}</span>
                  <span className={styles.times}>
                    {text.times}
                    {text.later > 0 && (
                      <span className={styles.later}> {t('history.dayLater', { count: text.later })}</span>
                    )}
                  </span>
                </div>
                <div className={styles.what}>
                  <span className={styles.links}>{text.links}</span>
                  <span className={styles.meta}>
                    {t(`history.mode.${session.mode}`)}
                    {session.isManual && <span className={styles.manual}>{t('history.manual')}</span>}
                  </span>
                </div>
                <span className={styles.duration}>{text.studied}</span>
                <div className={styles.actions}>
                  <Button
                    variant="secondary"
                    aria-label={t('history.editLabel', { when: text.when })}
                    onClick={() => onEdit(session)}
                  >
                    {t('history.edit')}
                  </Button>
                  <Button
                    variant="ghost"
                    aria-label={t('history.deleteLabel', { when: text.when })}
                    onClick={() => onDelete(session)}
                  >
                    {t('history.delete')}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
        {history.hasNextPage && (
          <div>
            <Button
              variant="secondary"
              disabled={history.isFetchingNextPage}
              onClick={() => void history.fetchNextPage()}
            >
              {history.isFetchingNextPage ? t('history.loadingMore') : t('history.showMore')}
            </Button>
          </div>
        )}
      </>
    )
  }

  return (
    <Card
      title={t('history.title')}
      className={styles.card}
      action={
        <Button variant="secondary" onClick={onAdd}>
          {t('history.add')}
        </Button>
      }
    >
      {body}
    </Card>
  )
}
