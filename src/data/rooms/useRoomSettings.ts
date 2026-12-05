import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  deleteRoom,
  leaveRoom,
  regenerateInviteLink,
  removeMember,
  renameRoom,
  setMemberLimit,
  setOwnerRole,
  stepDown,
  transferCreatorRole,
} from './roomSettings'
import { MY_ROOMS_KEY, roomKey, statsKey } from './useRooms'

// The room settings mutations (P3-08, task 058). After a change the room is fetched again
// before the mutation settles, so the dialog shows the new state; the rooms list follows
// (names, roles, counts). A failed call also refetches the room: the usual cause is a stale
// screen (a role lost, a member gone; Q7 (a)). Leaving and deleting do not wait for any
// refetch: the page navigates away at once (Q8 (a)), and the user channel refreshes the list.

export function useRoomSettings(roomId: string) {
  const client = useQueryClient()

  const refresh = async () => {
    void client.invalidateQueries({ queryKey: MY_ROOMS_KEY })
    await client.invalidateQueries({ queryKey: roomKey(roomId) })
  }
  const onError = () => void client.invalidateQueries({ queryKey: roomKey(roomId) })
  const options = { onSuccess: refresh, onError }

  return {
    rename: useMutation({ mutationFn: (name: string) => renameRoom(roomId, name), ...options }),
    setLimit: useMutation({ mutationFn: (limit: number) => setMemberLimit(roomId, limit), ...options }),
    newLink: useMutation({ mutationFn: () => regenerateInviteLink(roomId), ...options }),
    setOwner: useMutation({
      mutationFn: ({ userId, isOwner }: { userId: string; isOwner: boolean }) => setOwnerRole(roomId, userId, isOwner),
      ...options,
    }),
    stepDown: useMutation({ mutationFn: () => stepDown(roomId), ...options }),
    remove: useMutation({
      mutationFn: (userId: string) => removeMember(roomId, userId),
      onSuccess: async () => {
        // A removed member's minutes move to "Former members".
        void client.invalidateQueries({ queryKey: statsKey(roomId) })
        await refresh()
      },
      onError,
    }),
    handOver: useMutation({ mutationFn: (userId: string) => transferCreatorRole(roomId, userId), ...options }),
    leave: useMutation({
      mutationFn: (newCreatorId: string | null) => leaveRoom(roomId, newCreatorId),
      onSuccess: () => void client.invalidateQueries({ queryKey: MY_ROOMS_KEY, refetchType: 'none' }),
      onError,
    }),
    deleteRoom: useMutation({
      mutationFn: () => deleteRoom(roomId),
      onSuccess: () => void client.invalidateQueries({ queryKey: MY_ROOMS_KEY, refetchType: 'none' }),
      onError,
    }),
  }
}
