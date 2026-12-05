import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { homeLines, homeRooms } from '@/domain/rooms/homeRooms'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import { CreateRoomDialog } from './CreateRoomDialog'
import styles from './RoomLive.module.css'
import roomsStyles from './RoomsPage.module.css'
import { RoomLiveLines, RoomLiveSummary } from './RoomLiveLines'
import { useNameCompare } from './useCollator'
import { useLiveRooms } from './useLiveRooms'

// Home's "My rooms" card (P3-09, task 062; report 047 §2.6, UI_UX.md §2.2). A full-width row of
// the Home grid (Q1 (c)) with up to three rooms side by side, the active ones first (Q9 (a)); in
// each, the live summary and up to three others who are studying or online (Q2 (a), Q3 (a)).
// "All rooms" in the header and "+N more rooms" under the rooms (Q8 (a)). Without rooms: Create
// room opens the same dialog as on the Rooms page (Q7 (a)). Built in features/rooms and passed
// to Home by the router (ADR-0029). No live region (U10): statuses update silently.
export function MyRoomsCard() {
  const { t } = useTranslation('rooms')
  const live = useLiveRooms()
  const compare = useNameCompare()
  const [creating, setCreating] = useState(false)

  const hasRooms = live.state === 'ready' && live.rooms.length > 0
  const all = hasRooms ? (
    <Link to="/rooms" className={styles.link}>
      {t('home.all')}
    </Link>
  ) : undefined

  let content
  if (live.state === 'failed') {
    content = (
      <div className={roomsStyles.stack}>
        <p role="alert" className={roomsStyles.error}>
          <ErrorIcon />
          {t('loadFailed')}
        </p>
        <div>
          <Button variant="secondary" onClick={live.retry}>
            {t('retry')}
          </Button>
        </div>
      </div>
    )
  } else if (live.state === 'loading') {
    content = (
      <p role="status" className={styles.more}>
        {t('loading')}
      </p>
    )
  } else if (live.rooms.length === 0) {
    content = (
      <div className={styles.empty}>
        <p>{t('home.empty')}</p>
        <Button onClick={() => setCreating(true)}>{t('create.open')}</Button>
        <p className={styles.more}>{t('home.inviteNote')}</p>
      </div>
    )
  } else {
    const { shown, more } = homeRooms(live.rooms, live.viewerId, compare)
    content = (
      <>
        {live.rooms.some((room) => room.paused) && <p className={styles.more}>{t('room.livePaused')}</p>}
        <ul className={styles.homeRooms} aria-label={t('list.label')}>
          {shown.map((room) => {
            const lines = homeLines(room.members, live.viewerId, compare)
            return (
              <li key={room.roomId} className={styles.roomBlock}>
                <div className={styles.roomHead}>
                  <h3 className={styles.roomName}>
                    <Link to={`/rooms/${room.roomId}`}>{room.name}</Link>
                  </h3>
                  <RoomLiveSummary counts={room.counts} synced={room.synced} />
                </div>
                {lines.shown.length > 0 ? (
                  <RoomLiveLines members={lines.shown} synced={room.synced} more={lines.more} />
                ) : (
                  // Until Presence has synced, nobody's being online is known yet (Q5 (a)).
                  room.synced && <p className={styles.note}>{t('home.nobodyOnline')}</p>
                )}
              </li>
            )
          })}
        </ul>
        {more > 0 && <p className={styles.footer}>{t('home.moreRooms', { count: more })}</p>}
      </>
    )
  }

  return (
    <Card title={t('home.title')} action={all}>
      {content}
      {creating && <CreateRoomDialog onClose={() => setCreating(false)} />}
    </Card>
  )
}
