import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { DateRange } from '@/domain/stats/calendarDate'
import { getRoomStats, listLiveSessions } from './roomPage'
import { createRoom, getInviteRoom, getRoom, joinRoom, listMyRooms } from './rooms'
import type { CreateRoomInput } from './roomsSchemas'

// Rooms queries (P3-06, task 055; ADR-0034: hooks in data/). Every key starts with ROOMS_KEY,
// so the user channel (data/realtime) refreshes them all with one invalidate.

export const ROOMS_KEY = ['rooms'] as const
export const MY_ROOMS_KEY = [...ROOMS_KEY, 'mine'] as const
/** Room page (P3-07, task 057): running sessions and statistics, refetched by session events. */
export const LIVE_KEY = [...ROOMS_KEY, 'live'] as const
export const STATS_KEY = [...ROOMS_KEY, 'stats'] as const
export const roomKey = (roomId: string) => [...ROOMS_KEY, 'room', roomId] as const
export const liveKey = (roomId: string) => [...LIVE_KEY, roomId] as const
export const statsKey = (roomId: string) => [...STATS_KEY, roomId] as const
export const chatKey = (roomId: string) => [...ROOMS_KEY, 'chat', roomId] as const

export function useMyRooms() {
  return useQuery({ queryKey: MY_ROOMS_KEY, queryFn: listMyRooms })
}

export function useRoom(roomId: string) {
  return useQuery({ queryKey: roomKey(roomId), queryFn: () => getRoom(roomId) })
}

/** The running sessions of the room's current members (K17). */
export function useLiveSessions(roomId: string, memberIds: readonly string[] | undefined) {
  const ids = memberIds ? [...memberIds].sort() : []
  return useQuery({
    queryKey: [...liveKey(roomId), ids.join(',')],
    queryFn: () => listLiveSessions(ids),
    enabled: memberIds !== undefined,
  })
}

/** Key of the running sessions of all the user's roommates (P3-09); never a room id. */
export const myRoomsLiveKey = (userIds: string) => [...LIVE_KEY, 'mine', userIds] as const

/**
 * The running sessions of the members of all the user's rooms, in one query (P3-09, task 062,
 * Q6 (a)): a session counts in every room (ADR-0003), so Home and the Rooms page share it. Under
 * LIVE_KEY, so the user channel's session events refetch it like the room page's.
 */
export function useMyRoomsLiveSessions(memberIds: readonly string[] | undefined) {
  const ids = memberIds ? [...new Set(memberIds)].sort() : []
  return useQuery({
    queryKey: myRoomsLiveKey(ids.join(',')),
    queryFn: () => listLiveSessions(ids),
    enabled: memberIds !== undefined,
  })
}

/** get_room_stats for the range (DATABASE.md §5.8). */
export function useRoomStats(roomId: string, range: DateRange | null) {
  return useQuery({
    queryKey: [...statsKey(roomId), range?.from ?? null, range?.to ?? null],
    queryFn: () => getRoomStats(roomId, range!),
    enabled: range !== null,
  })
}

/** The invite page's preview; never retried, so a refused token shows its message at once. */
export function useInviteRoom(token: string | null) {
  return useQuery({
    queryKey: [...ROOMS_KEY, 'invite', token],
    queryFn: () => getInviteRoom(token!),
    enabled: token !== null,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
}

export function useCreateRoom() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateRoomInput) => createRoom(input),
    onSuccess: () => client.invalidateQueries({ queryKey: ROOMS_KEY }),
  })
}

export function useJoinRoom() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (token: string) => joinRoom(token),
    onSuccess: () => client.invalidateQueries({ queryKey: ROOMS_KEY }),
  })
}
