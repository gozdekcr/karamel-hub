import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useEffect } from 'react'
import type { RoomSummary } from '@/data/rooms/roomsSchemas'
import { LIVE_KEY, MY_ROOMS_KEY, ROOMS_KEY, STATS_KEY } from '@/data/rooms/useRooms'
import { supabase } from '@/data/supabase'
import { applyBindings } from './applyBindings'
import { USER_CHANNEL_BINDINGS } from './bindings'
import { membershipEffect } from './membershipChanges'
import { sessionEffect } from './sessionChanges'

// The user's own private channel `user:<uid>` (ADR-0040; DATABASE.md §6), opened once for the
// signed-in app (AppLayout). P3-06 (task 055) listens to the user's room_memberships rows, so
// the Rooms page and the room page update when the user is removed, leaves in another tab,
// joins elsewhere, or a room is deleted. P3-07 (task 057) adds sessions and session_pauses:
// a roommate starts, pauses or ends a session (bindings in ./bindings.ts, no DELETE).
//
// Rules from task 053: subscribe only to published tables; remove a refused channel at once;
// an event only triggers a refetch; on reconnect, refetch what may have been missed.

function myRooms(client: QueryClient): RoomSummary[] {
  return client.getQueryData<RoomSummary[]>(MY_ROOMS_KEY) ?? []
}

/** The user and every current member of the user's rooms, as held in the cache. */
function knownUserIds(client: QueryClient, userId: string): Set<string> {
  const ids = new Set([userId])
  for (const room of myRooms(client)) for (const member of room.members) ids.add(member.userId)
  return ids
}

export function useUserChannel(userId: string | null) {
  const client = useQueryClient()

  useEffect(() => {
    if (userId === null) return
    let channel: RealtimeChannel | null = null
    let cancelled = false
    let subscribedOnce = false

    void (async () => {
      // Private channels are authorized with the user's access token.
      await supabase.realtime.setAuth()
      if (cancelled) return
      const base = supabase.channel(`user:${userId}`, { config: { private: true } })
      channel = applyBindings(base, USER_CHANNEL_BINDINGS, { userId }, (binding, payload) => {
        if (binding.table === 'room_memberships') {
          const ownIds = new Set(myRooms(client).map((room) => room.membershipId))
          const effect = membershipEffect(payload, userId, ownIds)
          if (effect === 'none') return
          void client.invalidateQueries({ queryKey: ROOMS_KEY })
          // R5 (b): a new access token makes Realtime close room channels the user lost.
          if (effect === 'closed') void supabase.auth.refreshSession()
          return
        }
        if (binding.table !== 'sessions' && binding.table !== 'session_pauses') return
        const effect = sessionEffect({ table: binding.table, eventType: payload.eventType, new: payload.new }, knownUserIds(client, userId))
        if (effect.live) void client.invalidateQueries({ queryKey: LIVE_KEY })
        if (effect.stats) void client.invalidateQueries({ queryKey: STATS_KEY })
      }).subscribe((status) => {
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
