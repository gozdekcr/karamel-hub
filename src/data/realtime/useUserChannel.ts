import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useEffect } from 'react'
import type { RoomSummary } from '@/data/rooms/roomsSchemas'
import { MY_ROOMS_KEY, ROOMS_KEY } from '@/data/rooms/useRooms'
import { supabase } from '@/data/supabase'
import { membershipEffect, type MembershipChange } from './membershipChanges'

// The user's own private channel `user:<uid>` (ADR-0040; DATABASE.md §6), opened once for the
// signed-in app (AppLayout). P3-06 (task 055) listens to the user's room_memberships rows, so
// the Rooms page and the room page update when the user is removed, leaves in another tab,
// joins elsewhere, or a room is deleted. P3-07 adds sessions and session_pauses here.
//
// Rules from task 053: subscribe only to published tables; remove a refused channel at once;
// an event only triggers a refetch; on reconnect, refetch what may have been missed.

function ownMembershipIds(client: QueryClient): Set<string> {
  const rooms = client.getQueryData<RoomSummary[]>(MY_ROOMS_KEY) ?? []
  return new Set(rooms.map((room) => room.membershipId))
}

export function useUserChannel(userId: string | null) {
  const client = useQueryClient()

  useEffect(() => {
    if (userId === null) return
    let channel: RealtimeChannel | null = null
    let cancelled = false
    let subscribedOnce = false

    const onChange = (change: MembershipChange) => {
      const effect = membershipEffect(change, userId, ownMembershipIds(client))
      if (effect === 'none') return
      void client.invalidateQueries({ queryKey: ROOMS_KEY })
      // R5 (b): a new access token makes Realtime close room channels the user lost.
      if (effect === 'closed') void supabase.auth.refreshSession()
    }

    void (async () => {
      // Private channels are authorized with the user's access token.
      await supabase.realtime.setAuth()
      if (cancelled) return
      const table = { schema: 'public', table: 'room_memberships' } as const
      channel = supabase
        .channel(`user:${userId}`, { config: { private: true } })
        .on('postgres_changes', { ...table, event: 'INSERT', filter: `user_id=eq.${userId}` }, onChange)
        .on('postgres_changes', { ...table, event: 'UPDATE', filter: `user_id=eq.${userId}` }, onChange)
        // Delete events cannot be filtered (only the primary key is sent): matched by id.
        .on('postgres_changes', { ...table, event: 'DELETE' }, onChange)
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            // After a reconnect, changes made meanwhile were not delivered.
            if (subscribedOnce) void client.invalidateQueries({ queryKey: ROOMS_KEY })
            subscribedOnce = true
          } else if (status === 'CHANNEL_ERROR' && !subscribedOnce && channel) {
            // Refused (ADR-0040): remove it; the pages still refetch on focus.
            void supabase.removeChannel(channel)
            channel = null
          }
        })
    })()

    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [client, userId])
}
