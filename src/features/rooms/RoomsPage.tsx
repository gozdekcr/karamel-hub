import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { roomCardLines } from '@/domain/rooms/homeRooms'
import { sortByName } from '@/domain/rooms/roomList'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import { Page } from '@/shared/ui/Page'
import { CreateRoomDialog } from './CreateRoomDialog'
import settingsStyles from './RoomSettings.module.css'
import { RoomLiveLines, RoomLiveSummary } from './RoomLiveLines'
import liveStyles from './RoomLive.module.css'
import type { RoomsNotice } from './RoomSettingsDialog'
import styles from './RoomsPage.module.css'
import { useNameCompare } from './useCollator'
import { useLiveRooms, type LiveRoomView } from './useLiveRooms'

// The Rooms page (UI_UX.md §2.5; P3-06, task 055): the user's rooms by name (U7), each with
// the live summary (P3-09, task 062), its member count and up to four members with their live
// status, studying first, the viewer included (Q4 (a)). The list updates through the user channel (data/realtime) when
// the user is removed or a room is deleted, and through the room channels when other members
// join, leave or change role (S4, updated in task 063).
// No live region here (U10). Joining is by invite link only. After leaving or deleting a room
// (P3-08, task 058, Q8 (a)) one message says so; it takes the focus, as the dialog it came from
// is gone.
export function RoomsPage() {
  const { t } = useTranslation('rooms')
  const rooms = useLiveRooms()
  const compare = useNameCompare()
  const [creating, setCreating] = useState(false)
  const location = useLocation()
  const notice = (location.state as { notice?: RoomsNotice } | null)?.notice
  const noticeRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (notice) noticeRef.current?.focus()
  }, [notice])

  const sorted = rooms.state === 'ready' ? sortByName(rooms.rooms, compare) : []

  return (
    <Page
      title={t('title')}
      subtitle={t('subtitle')}
      aside={<Button onClick={() => setCreating(true)}>{t('create.open')}</Button>}
    >
      {notice && (
        <p ref={noticeRef} tabIndex={-1} role="status" className={settingsStyles.roomsNotice}>
          {t(notice.kind === 'deleted' ? 'settings.notice.deleted' : 'settings.notice.left', { name: notice.name })}
        </p>
      )}
      {rooms.state === 'loading' && <p role="status">{t('loading')}</p>}
      {rooms.state === 'failed' && (
        <div className={styles.stack}>
          <p role="alert" className={styles.error}>
            <ErrorIcon />
            {t('loadFailed')}
          </p>
          <div>
            <Button variant="secondary" onClick={rooms.retry}>
              {t('retry')}
            </Button>
          </div>
        </div>
      )}
      {rooms.state === 'ready' && sorted.length === 0 && <p className={styles.note}>{t('empty')}</p>}
      {sorted.length > 0 && (
        <ul className={styles.grid} aria-label={t('list.label')}>
          {sorted.map((room) => (
            <li key={room.roomId}>
              <RoomCard room={room} compare={compare} />
            </li>
          ))}
        </ul>
      )}
      {creating && <CreateRoomDialog onClose={() => setCreating(false)} />}
    </Page>
  )
}

function RoomCard({ room, compare }: { room: LiveRoomView; compare: (a: string, b: string) => number }) {
  const { t } = useTranslation('rooms')
  const { shown, more } = roomCardLines(room.members, compare)
  return (
    <Card>
      <div>
        <h2 className={styles.cardTitle}>
          <Link to={`/rooms/${room.roomId}`}>{room.name}</Link>
        </h2>
        <RoomLiveSummary counts={room.counts} synced={room.synced} />
        <p className={styles.meta}>{t('list.members', { count: room.members.length, limit: room.memberLimit })}</p>
      </div>
      {room.paused && <p className={liveStyles.more}>{t('room.livePaused')}</p>}
      <RoomLiveLines members={shown} synced={room.synced} more={more} />
    </Card>
  )
}
