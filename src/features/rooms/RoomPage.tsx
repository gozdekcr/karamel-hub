import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'react-router'
import { useRoomLive } from '@/data/realtime/roomChannels'
import { useLiveSessions, useMyRooms, useRoom, useRoomStats } from '@/data/rooms/useRooms'
import { useDayRollover } from '@/data/stats/useDayRollover'
import { useRangeParams } from '@/data/stats/useRangeParams'
import { useToday } from '@/data/stats/useStats'
import { useClockOffset, useServerNow } from '@/data/timer/useActiveSession'
import { memberStatus, orderMembers, runningStudyMs, summaryCounts } from '@/domain/rooms/memberStatus'
import { sortByName } from '@/domain/rooms/roomList'
import { roomTotals, type LiveMemberSession } from '@/domain/rooms/roomStats'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import { Page } from '@/shared/ui/Page'
import { InviteLinkCard } from './InviteLinkCard'
import { LiveSummary } from './LiveSummary'
import { MemberList, type MemberRow } from './MemberList'
import { RoomChat } from './RoomChat'
import styles from './RoomPage.module.css'
import { RoomSettingsDialog } from './RoomSettingsDialog'
import { RoomTimeCard } from './RoomTimeCard'
import { useNameCompare } from './useCollator'

// The room page (UI_UX.md §2.6; report 047 §2.4, §3; P3-06 task 055, completed in P3-07 task
// 057): the live summary under the title; members with live status (Presence from the room
// channel, sessions from the user channel); time in this room (get_room_stats plus the live
// part, server clock); chat; the invite link card; "Room settings" for everyone (P3-08, task
// 058, Q6 (a)). When the
// user's membership ends (removed, room deleted) the queries refetch through the user channel
// and the page says so once, with focus on its heading.

/** Elapsed times show whole minutes; redrawn twice a minute, never announced. */
const TICK_MS = 30_000

export function RoomPage() {
  const { t } = useTranslation('rooms')
  const { roomId = '' } = useParams()
  const location = useLocation()
  const created = (location.state as { created?: unknown } | null)?.created === true
  const room = useRoom(roomId)
  const mine = useMyRooms() // holds the membership id the user channel matches delete events with
  const compare = useNameCompare()
  const goneRef = useRef<HTMLHeadingElement>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const live = useRoomLive(roomId)
  const sessions = useLiveSessions(roomId, room.data?.members.map((m) => m.userId))
  const clock = useClockOffset()
  const now = useServerNow(clock.data ?? 0, TICK_MS)
  const today = useToday()
  useDayRollover(today.data?.dayEndsAt, clock.data ?? 0)
  const range = useRangeParams(today.data?.day ?? null)
  const stats = useRoomStats(roomId, range?.range ?? null)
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
  const viewerId = mine.data?.find((m) => m.roomId === roomId)?.userId ?? ''
  const sessionOf = new Map(sessions.data?.map((s) => [s.userId, s.session]))

  const rows = details.members.map((member) => {
    const session = sessionOf.get(member.userId)
    // The viewer is on the page, so online even before their own Presence comes back.
    const online = member.userId === viewerId || live.online.has(member.userId)
    return {
      userId: member.userId,
      displayName: member.displayName,
      isOwner: member.role === 'owner',
      isCreator: member.userId === details.creatorId,
      isYou: member.userId === viewerId,
      status: memberStatus(session, online),
      studyMs: runningStudyMs(session, now),
      online,
    } satisfies MemberRow & { online: boolean }
  })
  const counts = summaryCounts(rows)
  const byName = sortByName(
    details.members.map((m) => ({ userId: m.userId, displayName: m.displayName, name: m.displayName, id: m.userId })),
    compare,
  )

  const liveParts: LiveMemberSession[] = details.members.flatMap((m) => {
    const session = sessionOf.get(m.userId)
    return session ? [{ userId: m.userId, joinedAt: m.joinedAt, session }] : []
  })
  const totals =
    stats.data && today.data && range && sessions.data
      ? roomTotals(stats.data, range.range, today.data, liveParts, now)
      : null
  const timeZone = today.data?.timezone
  const todayDay = today.data?.day

  return (
    <Page
      title={details.name}
      subtitle={<LiveSummary counts={counts} ready={live.synced && sessions.isSuccess} />}
      aside={
        <Button variant="secondary" onClick={() => setSettingsOpen(true)}>
          {t('settings.open')}
        </Button>
      }
    >
      {live.status === 'paused' && <p className={styles.livePaused}>{t('room.livePaused')}</p>}
      <div className={styles.roomGrid}>
        <div className={styles.column}>
          <Card
            title={t('room.membersTitle')}
            action={t('room.membersCount', { count: rows.length, limit: details.memberLimit })}
          >
            <MemberList members={orderMembers(rows, compare)} />
            {rows.length === 1 && <p className={styles.note}>{t('room.alone')}</p>}
          </Card>
          <RoomTimeCard
            range={range}
            totals={totals}
            members={byName}
            failed={stats.isError || sessions.isError}
            onRetry={() => {
              if (stats.isError) void stats.refetch()
              if (sessions.isError) void sessions.refetch()
            }}
          />
        </div>
        <div className={styles.column}>
          {timeZone && todayDay ? (
            <RoomChat
              roomId={roomId}
              viewerId={viewerId}
              names={new Map(details.members.map((m) => [m.userId, m.displayName]))}
              timeZone={timeZone}
              today={todayDay}
            />
          ) : (
            <Card title={t('chat.title')}>
              <p role="status">{t('loading')}</p>
            </Card>
          )}
          <InviteLinkCard token={details.inviteToken} highlighted={created} />
        </div>
      </div>
      {settingsOpen && (
        <RoomSettingsDialog room={details} viewerId={viewerId} onClose={() => setSettingsOpen(false)} />
      )}
    </Page>
  )
}
