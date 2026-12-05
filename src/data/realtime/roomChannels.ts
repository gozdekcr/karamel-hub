import type { QueryClient } from '@tanstack/react-query'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useSyncExternalStore } from 'react'
import { refreshNewerMessages } from '@/data/rooms/useRoomChat'
import { chatKey, liveKey, MY_ROOMS_KEY, roomKey, statsKey, useMyRooms } from '@/data/rooms/useRooms'
import { supabase } from '@/data/supabase'
import { applyBindings } from './applyBindings'
import { ROOM_CHANNEL_BINDINGS } from './bindings'

// One private channel `room:<id>` per room of the user (P3-07, task 057, Q1 (a) and Q2;
// DATABASE.md §6, ADR-0017), opened for the whole signed-in app (AppLayout), so "Online" means
// the app is open, not only the room page. At most 10 rooms (ADR-0038), far below 100 channels
// per connection. Each channel carries:
// - Presence with the user's own id as the key and an empty payload; names never come from a
//   payload (T7);
// - the room's chat and memberships (Postgres Changes filtered by room_id).
//
// Rules from task 053: a refused channel is removed at once; an event only triggers a query
// (R6); after a reconnect, what may have been missed is fetched again. The channel of a room
// the user left closes when the rooms list no longer has it; R5 (b) makes Realtime close it
// earlier.

export type RoomLiveState = {
  /** connecting: not joined yet; live: joined; paused: the connection dropped; refused: removed. */
  status: 'connecting' | 'live' | 'paused' | 'refused'
  /** User ids with Presence in the room (any key; the page keeps current members only). */
  online: ReadonlySet<string>
  /** The first Presence state has arrived since the channel opened. */
  synced: boolean
}

const NOT_OPEN: RoomLiveState = { status: 'connecting', online: new Set(), synced: false }

type Entry = { channel: RealtimeChannel | null; joinedOnce: boolean }

let currentUser: string | null = null
const entries = new Map<string, Entry>()
const states = new Map<string, RoomLiveState>()
const listeners = new Set<() => void>()
/** Grows with every change of `states`, so a hook reading several rooms knows when to redraw. */
let version = 0

function notify() {
  version += 1
  for (const listener of listeners) listener()
}

function setState(roomId: string, next: Partial<RoomLiveState>) {
  states.set(roomId, { ...(states.get(roomId) ?? NOT_OPEN), ...next })
  notify()
}

function close(roomId: string) {
  const entry = entries.get(roomId)
  entries.delete(roomId)
  states.delete(roomId)
  if (entry?.channel) void supabase.removeChannel(entry.channel)
  notify()
}

function onRoomChange(client: QueryClient, roomId: string, table: string) {
  if (table === 'room_messages') {
    const observed = (client.getQueryCache().find({ queryKey: chatKey(roomId) })?.getObserversCount() ?? 0) > 0
    // A chat that is not on screen is only marked stale; it loads when the page opens.
    if (observed) void refreshNewerMessages(client, roomId)
    else void client.invalidateQueries({ queryKey: chatKey(roomId), refetchType: 'none' })
    return
  }
  // Someone joined, left, was removed or changed role: the members, their sessions and the
  // statistics (a former member's minutes move to the "Former members" row), and the rooms
  // list of Home and the Rooms page (S4 updated, accepted in task 063: other members' changes
  // show live there too, through this same channel).
  void client.invalidateQueries({ queryKey: MY_ROOMS_KEY })
  void client.invalidateQueries({ queryKey: roomKey(roomId) })
  void client.invalidateQueries({ queryKey: liveKey(roomId) })
  void client.invalidateQueries({ queryKey: statsKey(roomId) })
}

async function open(client: QueryClient, userId: string, roomId: string) {
  const entry: Entry = { channel: null, joinedOnce: false }
  entries.set(roomId, entry)
  setState(roomId, NOT_OPEN)
  await supabase.realtime.setAuth()
  if (entries.get(roomId) !== entry || currentUser !== userId) return

  const base = supabase.channel(`room:${roomId}`, { config: { private: true, presence: { key: userId } } })
  const channel = applyBindings(base, ROOM_CHANNEL_BINDINGS, { userId, roomId }, (binding) =>
    onRoomChange(client, roomId, binding.table),
  ).on('presence', { event: 'sync' }, () => {
    if (entries.get(roomId) === entry) {
      setState(roomId, { online: new Set(Object.keys(channel.presenceState())), synced: true })
    }
  })
  entry.channel = channel
  channel.subscribe((status) => {
    if (entries.get(roomId) !== entry) return
    if (status === 'SUBSCRIBED') {
      if (entry.joinedOnce) {
        // Reconnected: events of the gap were not delivered.
        onRoomChange(client, roomId, 'room_memberships')
        void refreshNewerMessages(client, roomId)
      }
      entry.joinedOnce = true
      setState(roomId, { status: 'live' })
      void channel.track({})
    } else if (status === 'CHANNEL_ERROR' && !entry.joinedOnce) {
      // Refused (not a member any more, or the room is gone): never left retrying (ADR-0040).
      void supabase.removeChannel(channel)
      entry.channel = null
      setState(roomId, { status: 'refused', online: new Set() })
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
      setState(roomId, { status: 'paused' })
    }
  })
}

/** Opens the channels of these rooms and closes all others; a new user closes everything. */
export function syncRoomChannels(client: QueryClient, userId: string | null, roomIds: readonly string[]) {
  if (userId !== currentUser) {
    for (const roomId of [...entries.keys()]) close(roomId)
    currentUser = userId
  }
  if (userId === null) return
  const wanted = new Set(roomIds)
  for (const roomId of [...entries.keys()]) if (!wanted.has(roomId)) close(roomId)
  for (const roomId of wanted) if (!entries.has(roomId)) void open(client, userId, roomId)
}

let pendingRelease: number | undefined

/**
 * The app layout's hook: keeps one channel per room of the user. On unmount the channels close
 * after a tick, so React's StrictMode remount (or a quick remount) reuses them.
 */
export function useRoomChannels(userId: string | null) {
  const client = useQueryClient()
  const rooms = useMyRooms()
  const ids = rooms.data?.map((room) => room.roomId).sort().join(',')

  useEffect(() => {
    window.clearTimeout(pendingRelease)
    if (ids === undefined && userId !== null) return // the list is loading: keep what is open
    syncRoomChannels(client, userId, ids ? ids.split(',') : [])
  }, [client, userId, ids])

  useEffect(
    () => () => {
      pendingRelease = window.setTimeout(() => syncRoomChannels(client, null, []), 0)
    },
    [client],
  )
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Presence and connection state of one room, for the room page. */
export function useRoomLive(roomId: string): RoomLiveState {
  return useSyncExternalStore(subscribe, () => states.get(roomId) ?? NOT_OPEN)
}

/**
 * Presence and connection state of several rooms, for the live room cards of Home and the
 * Rooms page (P3-09, task 062, Q6 (a)): read from the same channels, never a new one.
 */
export function useRoomsLive(roomIds: readonly string[]): ReadonlyMap<string, RoomLiveState> {
  useSyncExternalStore(subscribe, () => version)
  return new Map(roomIds.map((roomId) => [roomId, states.get(roomId) ?? NOT_OPEN]))
}
