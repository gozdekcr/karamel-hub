import { useTranslation } from 'react-i18next'
import type { MemberStatus } from '@/domain/rooms/memberStatus'
import { wholeMinutes } from '@/domain/timer/elapsed'
import { useDuration } from '@/shared/format/duration'
import styles from './RoomPage.module.css'

// The room's current members with their live status (UI_UX.md §2.6; report 047 §2.4, §3.1,
// §3.2). Status by text and shape, never colour alone: studying = filled dot + "Studying · …"
// (paused: "Paused · …", which never says whether it is a Pomodoro break: the mode is private),
// online = ring + "Online", offline = no mark + "Offline". Marks and the initial are hidden from
// screen readers; the text carries the meaning. Elapsed time in whole minutes, not live.

export type MemberRow = {
  userId: string
  displayName: string
  isOwner: boolean
  isCreator: boolean
  isYou: boolean
  status: MemberStatus
  studyMs: number
}

export function MemberList({ members }: { members: readonly MemberRow[] }) {
  const { t } = useTranslation('rooms')
  const duration = useDuration()

  return (
    <ul className={styles.memberList}>
      {members.map((member) => {
        const minutes = duration(wholeMinutes(member.studyMs))
        return (
          <li key={member.userId} className={styles.memberRow} data-status={member.status}>
            <span className={styles.avatar} aria-hidden="true">
              {Array.from(member.displayName)[0]?.toLocaleUpperCase() ?? '?'}
            </span>
            <span className={styles.memberText}>
              <span className={styles.memberName}>
                {member.displayName}
                {member.isYou && ` ${t('room.you')}`}
                {member.isOwner && <span className={styles.badge}>{t('room.owner')}</span>}
                {member.isCreator && <span className={styles.badge}>{t('room.creator')}</span>}
              </span>
              <span className={styles[member.status]}>
                <span className={styles.mark} aria-hidden="true" />
                {member.status === 'studying' && t('room.status.studying', { duration: minutes })}
                {member.status === 'paused' && t('room.status.paused', { duration: minutes })}
                {member.status === 'online' && t('room.status.online')}
                {member.status === 'offline' && t('room.status.offline')}
              </span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
