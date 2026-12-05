import { useTranslation } from 'react-i18next'
import { statusKnown } from '@/domain/rooms/homeRooms'
import type { SummaryCounts } from '@/domain/rooms/memberStatus'
import { wholeMinutes } from '@/domain/timer/elapsed'
import { useDuration } from '@/shared/format/duration'
import styles from './RoomLive.module.css'
import roomStyles from './RoomPage.module.css'
import type { LiveMemberRow } from './useLiveRooms'

// Compact member lines with live status for the room cards of Home and the Rooms page (P3-09,
// task 062). The marks and texts are the room page's (MemberList): status by text and shape,
// never colour alone; marks and the initial are hidden from screen readers. Before Presence has
// synced, "Online" or "Offline" is not known, so only a running session's status is shown
// (Q5 (a)). Nothing here is a live region (U10).

export function RoomLiveLines({
  members,
  synced,
  more,
}: {
  members: readonly LiveMemberRow[]
  synced: boolean
  more: number
}) {
  const { t } = useTranslation('rooms')
  const duration = useDuration()
  return (
    <ul className={styles.lines}>
      {members.map((member) => {
        // In a narrow card the status may wrap after "·", never inside the duration ("1 h 12 | min").
        const minutes = duration(wholeMinutes(member.studyMs)).replace(/ /g, ' ')
        const known = statusKnown(member.status, member.isYou, synced)
        return (
          <li key={member.userId} className={styles.line} data-status={known ? member.status : undefined}>
            <span className={styles.avatar} aria-hidden="true">
              {Array.from(member.displayName)[0]?.toLocaleUpperCase() ?? '?'}
            </span>
            <span className={styles.lineText}>
              <span className={styles.name}>
                {member.displayName}
                {member.isYou && ` ${t('room.you')}`}
              </span>
              {known && (
                <span className={roomStyles[member.status]}>
                  <span className={roomStyles.mark} aria-hidden="true" />
                  {member.status === 'studying' && t('room.status.studying', { duration: minutes })}
                  {member.status === 'paused' && t('room.status.paused', { duration: minutes })}
                  {member.status === 'online' && t('room.status.online')}
                  {member.status === 'offline' && t('room.status.offline')}
                </span>
              )}
            </span>
          </li>
        )
      })}
      {more > 0 && <li className={styles.more}>{t('list.more', { count: more })}</li>}
    </ul>
  )
}

/** "3 of 5 online · 2 studying"; before Presence has synced, "5 members · 2 studying". */
export function RoomLiveSummary({ counts, synced }: { counts: SummaryCounts; synced: boolean }) {
  const { t } = useTranslation('rooms')
  return (
    <p className={styles.summary} data-testid="room-card-summary">
      {synced
        ? t('room.summary', counts)
        : t('live.summaryPending', { count: counts.members, studying: counts.studying })}
    </p>
  )
}
