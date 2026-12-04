import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { RoomSummary } from '@/data/rooms/roomsSchemas'
import { useMyRooms } from '@/data/rooms/useRooms'
import { memberLines, sortByName } from '@/domain/rooms/roomList'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import { Page } from '@/shared/ui/Page'
import { CreateRoomDialog } from './CreateRoomDialog'
import styles from './RoomsPage.module.css'
import { useNameCompare } from './useCollator'

// The Rooms page (UI_UX.md §2.5; P3-06, task 055): the user's rooms by name (U7), each with
// its member count and up to four members by display name. Online and studying come with
// Presence (S3 (a): P3-09). The list updates through the user channel (data/realtime) when
// the user is removed or a room is deleted, and on focus for other members' changes (S4 (a)).
// No live region here (U10). Joining is by invite link only.
export function RoomsPage() {
  const { t } = useTranslation('rooms')
  const rooms = useMyRooms()
  const compare = useNameCompare()
  const [creating, setCreating] = useState(false)

  const sorted = rooms.data ? sortByName(rooms.data.map((room) => ({ ...room, id: room.roomId })), compare) : []

  return (
    <Page
      title={t('title')}
      subtitle={t('subtitle')}
      aside={<Button onClick={() => setCreating(true)}>{t('create.open')}</Button>}
    >
      {rooms.isPending && <p role="status">{t('loading')}</p>}
      {rooms.isError && (
        <div className={styles.stack}>
          <p role="alert" className={styles.error}>
            <ErrorIcon />
            {t('loadFailed')}
          </p>
          <div>
            <Button variant="secondary" onClick={() => void rooms.refetch()}>
              {t('retry')}
            </Button>
          </div>
        </div>
      )}
      {rooms.isSuccess && sorted.length === 0 && <p className={styles.note}>{t('empty')}</p>}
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

function RoomCard({ room, compare }: { room: RoomSummary; compare: (a: string, b: string) => number }) {
  const { t } = useTranslation('rooms')
  const { shown, more } = memberLines(
    room.members.map((member) => ({ ...member, name: member.displayName, id: member.userId })),
    compare,
  )
  return (
    <Card>
      <h2 className={styles.cardTitle}>
        <Link to={`/rooms/${room.roomId}`}>{room.name}</Link>
      </h2>
      <p className={styles.meta}>{t('list.members', { count: room.members.length, limit: room.memberLimit })}</p>
      <ul className={styles.names}>
        {shown.map((member) => (
          <li key={member.userId}>{member.displayName}</li>
        ))}
        {more > 0 && <li className={styles.note}>{t('list.more', { count: more })}</li>}
      </ul>
    </Card>
  )
}
