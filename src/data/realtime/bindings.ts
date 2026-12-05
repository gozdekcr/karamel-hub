// The Postgres Changes bindings of the app's private channels (DATABASE.md §6; ADR-0040). Kept
// as data so a unit test can check the rules of task 053 and the quota decision of task 057:
// - only published tables (a subscription to any other one stops every binding of the channel);
// - DELETE only on room_memberships, on the user channel (a room deleted while open). A delete
//   event is not filtered by RLS and reaches every subscriber of the table (SECURITY.md §2.7),
//   so each one costs a message per signed-in user. An active session and its pauses are never
//   deleted (delete_session and edit_session refuse them: session_active), and a roommate reads
//   nothing else, so sessions and session_pauses need no DELETE binding.

export const PUBLISHED_TABLES = ['sessions', 'session_pauses', 'room_messages', 'room_memberships'] as const
export type PublishedTable = (typeof PUBLISHED_TABLES)[number]

export type Binding = {
  table: PublishedTable
  event: 'INSERT' | 'UPDATE' | 'DELETE'
  /** user: `user_id=eq.<uid>`; room: `room_id=eq.<room id>`; null: no filter (RLS decides). */
  filter: 'user' | 'room' | null
}

/** `user:<uid>`: own memberships (P3-06) and the sessions readable to the user (P3-07). */
export const USER_CHANNEL_BINDINGS: readonly Binding[] = [
  { table: 'room_memberships', event: 'INSERT', filter: 'user' },
  { table: 'room_memberships', event: 'UPDATE', filter: 'user' },
  { table: 'room_memberships', event: 'DELETE', filter: null },
  // Sessions have no room_id (ADR-0003): unfiltered, RLS sends own and roommates' rows.
  { table: 'sessions', event: 'INSERT', filter: null },
  { table: 'sessions', event: 'UPDATE', filter: null },
  { table: 'session_pauses', event: 'INSERT', filter: null },
  { table: 'session_pauses', event: 'UPDATE', filter: null },
]

/** `room:<id>`: the room's chat and memberships, next to its Presence (P3-07). */
export const ROOM_CHANNEL_BINDINGS: readonly Binding[] = [
  { table: 'room_messages', event: 'INSERT', filter: 'room' },
  { table: 'room_memberships', event: 'INSERT', filter: 'room' },
  { table: 'room_memberships', event: 'UPDATE', filter: 'room' },
]

/** The binding's filter string, or undefined for none. */
export function filterOf(binding: Binding, ids: { userId: string; roomId?: string }): string | undefined {
  if (binding.filter === 'user') return `user_id=eq.${ids.userId}`
  if (binding.filter === 'room') {
    if (!ids.roomId) throw new Error('room binding without a room id')
    return `room_id=eq.${ids.roomId}`
  }
  return undefined
}
