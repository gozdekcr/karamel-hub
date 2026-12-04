import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createRoom, getInviteRoom, getRoom, joinRoom, listMyRooms } from './rooms'
import type { CreateRoomInput } from './roomsSchemas'

// Rooms queries (P3-06, task 055; ADR-0034: hooks in data/). Every key starts with ROOMS_KEY,
// so the user channel (data/realtime) refreshes them all with one invalidate.

export const ROOMS_KEY = ['rooms'] as const
export const MY_ROOMS_KEY = [...ROOMS_KEY, 'mine'] as const

export function useMyRooms() {
  return useQuery({ queryKey: MY_ROOMS_KEY, queryFn: listMyRooms })
}

export function useRoom(roomId: string) {
  return useQuery({ queryKey: [...ROOMS_KEY, 'room', roomId], queryFn: () => getRoom(roomId) })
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
