import { useTranslation } from 'react-i18next'
import type { RoomTotals } from '@/domain/rooms/roomStats'
import { useDuration } from '@/shared/format/duration'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { RangeBar, type RangeControl } from '@/shared/ui/RangeBar'
import styles from './RoomPage.module.css'

// "Time in this room" (UI_UX.md §2.6; ADR-0039; task 057): the range bar (Week / Month), the
// room total, "Studied together", one row per current member ordered by display name, never by
// time (K4), and one "Former members" row when it is not zero. Values from get_room_stats plus
// the running sessions' live part (roomTotals, K9, K18). A range without study shows zeros.

export type TimeMember = { userId: string; displayName: string }

type Props = {
  range: RangeControl | null
  totals: RoomTotals | null
  /** Current members, already ordered by display name. */
  members: readonly TimeMember[]
  failed: boolean
  onRetry: () => void
}

export function RoomTimeCard({ range, totals, members, failed, onRetry }: Props) {
  const { t } = useTranslation('rooms')
  const duration = useDuration()

  let body
  if (failed) {
    body = (
      <>
        <p role="alert">{t('time.loadFailed')}</p>
        <div>
          <Button variant="secondary" onClick={onRetry}>
            {t('retry')}
          </Button>
        </div>
      </>
    )
  } else if (!totals) {
    body = <p role="status">{t('loading')}</p>
  } else {
    body = (
      <>
        <dl className={styles.totals}>
          <div className={styles.totalRow}>
            <dt>{t('time.total')}</dt>
            <dd>{duration(totals.totalMinutes)}</dd>
          </div>
          <div className={styles.totalRow}>
            <dt>{t('time.together')}</dt>
            <dd>{duration(totals.sharedMinutes)}</dd>
          </div>
        </dl>
        <dl className={styles.perMember} aria-label={t('time.perMember')}>
          {members.map((member) => (
            <div key={member.userId} className={styles.memberTime}>
              <dt>{member.displayName}</dt>
              <dd>{duration(totals.members[member.userId] ?? 0)}</dd>
            </div>
          ))}
          {totals.formerMinutes > 0 && (
            <div className={styles.memberTime}>
              <dt>{t('time.former')}</dt>
              <dd>{duration(totals.formerMinutes)}</dd>
            </div>
          )}
        </dl>
        <details className={styles.explain}>
          <summary>{t('time.explain')}</summary>
          <p>{t('time.explainTotal')}</p>
          <p>{t('time.explainTogether')}</p>
        </details>
      </>
    )
  }

  return (
    <Card title={t('time.title')}>
      <div className={styles.stack}>
        {range && <RangeBar range={range} />}
        {body}
      </div>
    </Card>
  )
}
