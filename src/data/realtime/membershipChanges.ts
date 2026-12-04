// What a Postgres Changes event on room_memberships means for the signed-in user (P3-06,
// task 055; DATABASE.md §6). Events only trigger a refetch (R6). A delete event carries only
// the primary key and reaches every subscriber (SECURITY.md §2.7): it matters only if the id
// is one of the user's own memberships the client already holds. Pure, so it is unit-tested.

export type MembershipChange = {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE'
  new: Record<string, unknown>
  old: Record<string, unknown>
}

/**
 * none: not about the user; refetch: the user's rooms changed (joined somewhere, a role
 * changed); closed: one of the user's memberships ended (removed, left in another tab, or the
 * room was deleted), so the session is refreshed too (R5 (b)).
 */
export type MembershipEffect = 'none' | 'refetch' | 'closed'

export function membershipEffect(
  change: MembershipChange,
  userId: string,
  ownMembershipIds: ReadonlySet<string>,
): MembershipEffect {
  if (change.eventType === 'DELETE') {
    const id = change.old.id
    return typeof id === 'string' && ownMembershipIds.has(id) ? 'closed' : 'none'
  }
  if (change.new.user_id !== userId) return 'none'
  if (change.eventType === 'UPDATE' && change.new.left_at != null) return 'closed'
  return 'refetch'
}
