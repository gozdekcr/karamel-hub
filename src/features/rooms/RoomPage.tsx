import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'react-router'
import { useMyRooms, useRoom } from '@/data/rooms/useRooms'
import { sortByName } from '@/domain/rooms/roomList'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import { Page } from '@/shared/ui/Page'
import { InviteLinkCard } from './InviteLinkCard'
import styles from './RoomsPage.module.css'
import { useNameCompare } from './useCollator'

// The room page as built in P3-06 (task 055, S2 (a)): name, member count, the invite link
// card and the current members by display name with role badges as words (U13: no join
// dates). P3-07 adds live status, time statistics and chat; P3-08 the settings dialog.
// When the user's membership ends (removed, room deleted) the queries refetch through the
// user channel and the page says so once, with focus on its heading (UI_UX.md §2.6).
export function RoomPage() {
  const { t } = useTranslation('rooms')
  const { roomId = '' } = useParams()
  const location = useLocation()
  const created = (location.state as { created?: unknown } | null)?.created === true
  const room = useRoom(roomId)
  const mine = useMyRooms() // holds the membership id the user channel matches delete events with
  const compare = useNameCompare()
  const goneRef = useRef<HTMLHeadingElement>(null)
  const isMember = mine.data?.some((m) => m.roomId === roomId)
  const gone = room.isSuccess && (room.data === null || (mine.isSuccess && !isMember))

  useEffect(() => {
    if (gone) goneRef.current?.focus()
  }, [gone])

  if (room.isPending) return <Page title={t('title')}><p role="status">{t('loading')}</p></Page>
  if (room.isError) {
    return (
      <Page title={t('title')}>
        <p role="alert" className={styles.error}>
          <ErrorIcon />
          {t('loadFailed')}
        </p>
        <div>
          <Button variant="secondary" onClick={() => void room.refetch()}>
            {t('retry')}
          </Button>
        </div>
      </Page>
    )
  }
  if (gone || room.data === null) {
    return (
      <main className={styles.stack}>
        <h1 ref={goneRef} tabIndex={-1}>
          {t('title')}
        </h1>
        <p role="alert" className={styles.error}>
          <ErrorIcon />
          {t('room.gone')}
        </p>
        <Link to="/rooms">{t('room.backToRooms')}</Link>
      </main>
    )
  }

  const details = room.data
  const members = sortByName(
    details.members.map((member) => ({ ...member, name: member.displayName, id: member.userId })),
    compare,
  )
  const me = mine.data?.find((m) => m.roomId === roomId)

  return (
    <Page title={details.name} subtitle={t('room.membersCount', { count: members.length, limit: details.memberLimit })}>
      <div className={styles.columns}>
        <InviteLinkCard token={details.inviteToken} highlighted={created} />
        <Card title={t('room.membersTitle')}>
          <ul className={styles.members}>
            {members.map((member) => (
              <li key={member.userId} className={styles.member}>
                <span>
                  {member.displayName}
                  {member.userId === me?.userId && ` ${t('room.you')}`}
                </span>
                {member.role === 'owner' && <span className={styles.badge}>{t('room.owner')}</span>}
                {member.userId === details.creatorId && <span className={styles.badge}>{t('room.creator')}</span>}
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <p className={styles.note}>{t('room.more')}</p>
    </Page>
  )
}
