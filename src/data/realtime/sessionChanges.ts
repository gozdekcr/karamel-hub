// What a sessions / session_pauses event on the user channel means (P3-07, task 057; DATABASE.md
// §6). Events only trigger a refetch (R6): the payload is used only to see whose row it is.
// RLS sends the user's own rows and those of anyone they share a room with (in any room), so
// an event about someone outside the rooms held in the cache is ignored. A session that ended
// also moves into the SQL statistics (the ending update arrives thanks to the one-minute
// roommate window, task 053). Pure, so it is unit-tested.

export type SessionChange = {
  table: 'sessions' | 'session_pauses'
  eventType: 'INSERT' | 'UPDATE' | 'DELETE'
  new: Record<string, unknown>
}

/** live: refetch the running sessions; stats: refetch the room statistics too. */
export type SessionEffect = { live: boolean; stats: boolean }

export function sessionEffect(change: SessionChange, knownUserIds: ReadonlySet<string>): SessionEffect {
  const userId = change.new.user_id
  if (typeof userId !== 'string' || !knownUserIds.has(userId)) return { live: false, stats: false }
  const ended = change.table === 'sessions' && change.new.ended_at != null
  return { live: true, stats: ended }
}
