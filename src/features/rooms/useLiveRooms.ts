import { useRoomsLive } from '@/data/realtime/roomChannels'
import type { RoomSummary } from '@/data/rooms/roomsSchemas'
import { useMyRooms, useMyRoomsLiveSessions } from '@/data/rooms/useRooms'
import { useClockOffset, useServerNow } from '@/data/timer/useActiveSession'
import { memberStatus, runningStudyMs, summaryCounts, type SummaryCounts } from '@/domain/rooms/memberStatus'
import type { MemberRow } from './MemberList'

// The user's rooms with live status, for Home's "My rooms" card and the Rooms page cards
// (P3-09, task 062; UI_UX.md §2.2, §2.5). Nothing new is opened (Q6 (a)): the rooms list, the
// room channels' Presence (opened for the whole app, P3-07) and one query for the running
// sessions of all members, refetched by the user channel's session events. Studying comes from
// sessions (T7), online from Presence; the viewer has the app open, so is online.

/** Elapsed times show whole minutes; redrawn twice a minute, never announced. */
const TICK_MS = 30_000

export type LiveMemberRow = MemberRow & { online: boolean }

export type LiveRoomView = {
  id: string
  roomId: string
  name: string
  memberLimit: number
  members: LiveMemberRow[]
  counts: SummaryCounts
  /** Presence has synced: who is online is known (Q5 (a): until then it is not shown). */
  synced: boolean
  /** The room's channel dropped: the last known state stays, with a note (Q5 (a)). */
  paused: boolean
}

export type LiveRooms =
  | { state: 'loading' }
  | { state: 'failed'; retry: () => void }
  | { state: 'ready'; viewerId: string; rooms: LiveRoomView[] }

export function useLiveRooms(): LiveRooms {
  const rooms = useMyRooms()
  const memberIds = rooms.data?.flatMap((room) => room.members.map((m) => m.userId))
  const sessions = useMyRoomsLiveSessions(memberIds)
  const live = useRoomsLive(rooms.data?.map((room) => room.roomId) ?? [])
  const clock = useClockOffset()
  const now = useServerNow(clock.data ?? 0, TICK_MS)

  if (rooms.isError || sessions.isError) {
    return {
      state: 'failed',
      retry: () => {
        if (rooms.isError) void rooms.refetch()
        if (sessions.isError) void sessions.refetch()
      },
    }
  }
  if (!rooms.data || (rooms.data.length > 0 && !sessions.data)) return { state: 'loading' }

  const sessionOf = new Map(sessions.data?.map((s) => [s.userId, s.session]))
  const view = (room: RoomSummary): LiveRoomView => {
    const state = live.get(room.roomId)
    const members = room.members.map((member): LiveMemberRow => {
      const session = sessionOf.get(member.userId)
      const isYou = member.userId === room.userId
      const online = isYou || (state?.online.has(member.userId) ?? false)
      return {
        userId: member.userId,
        displayName: member.displayName,
        isOwner: member.role === 'owner',
        isCreator: member.userId === room.creatorId,
        isYou,
        status: memberStatus(session, online),
        studyMs: runningStudyMs(session, now),
        online,
      }
    })
    return {
      id: room.roomId,
      roomId: room.roomId,
      name: room.name,
      memberLimit: room.memberLimit,
      members,
      counts: summaryCounts(members),
      synced: state?.synced ?? false,
      paused: state?.status === 'paused',
    }
  }
  return { state: 'ready', viewerId: rooms.data[0]?.userId ?? '', rooms: rooms.data.map(view) }
}
