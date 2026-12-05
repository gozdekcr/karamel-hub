import '@/data/zodConfig'
import { z } from 'zod'
import { ApiError, mapApiError, type DatabaseErrorLike } from '@/data/apiErrors'
import { requireUserId } from '@/data/currentUser'
import { supabase } from '@/data/supabase'
import {
  inviteRoomSchema,
  memberRowSchema,
  myMembershipRowSchema,
  profileNameRowSchema,
  roomRowSchema,
  type CreateRoomInput,
  type InviteRoom,
  type RoomDetails,
  type RoomMember,
  type RoomSummary,
} from './roomsSchemas'

// Rooms data (P3-06, task 055; DATABASE.md §5.5). The user's own memberships are read with an
// explicit user filter (task 049); members of a room are read through the roommate policies
// (K6). room_memberships.user_id references auth.users, not profiles, so display names come
// from a second query. Function errors come back as ApiError codes.

function fail(error: DatabaseErrorLike): never {
  throw new ApiError(mapApiError(error))
}

/** The current members of these rooms, with display names. */
async function listMembers(roomIds: readonly string[]): Promise<Map<string, RoomMember[]>> {
  const byRoom = new Map<string, RoomMember[]>(roomIds.map((id) => [id, []]))
  if (roomIds.length === 0) return byRoom
  const memberships = await supabase
    .from('room_memberships')
    .select('room_id, user_id, role, joined_at')
    .in('room_id', roomIds)
    .is('left_at', null)
  if (memberships.error) throw memberships.error
  const rows = z.array(memberRowSchema).parse(memberships.data)

  const userIds = [...new Set(rows.map((row) => row.user_id))]
  const profiles = await supabase.from('profiles').select('user_id, display_name').in('user_id', userIds)
  if (profiles.error) throw profiles.error
  const names = new Map(z.array(profileNameRowSchema).parse(profiles.data).map((p) => [p.user_id, p.display_name]))

  for (const row of rows) {
    byRoom.get(row.room_id)?.push({
      userId: row.user_id,
      displayName: names.get(row.user_id) ?? '',
      role: row.role,
      joinedAt: row.joined_at,
    })
  }
  return byRoom
}

/** The user's rooms (open memberships), with their current members; unordered. */
export async function listMyRooms(): Promise<RoomSummary[]> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('room_memberships')
    .select('id, room_id, role, rooms!inner(name, member_limit, creator_id)')
    .eq('user_id', userId)
    .is('left_at', null)
  if (error) throw error
  const mine = z.array(myMembershipRowSchema).parse(data)
  const members = await listMembers(mine.map((m) => m.roomId))
  return mine.map((m) => ({ ...m, userId, members: members.get(m.roomId) ?? [] }))
}

/** A room the user is a member of, or null when it is gone or the user is not a member. */
export async function getRoom(roomId: string): Promise<RoomDetails | null> {
  // A malformed id in the address bar is a room the user cannot see, not a failed call.
  if (!z.uuid().safeParse(roomId).success) return null
  const { data, error } = await supabase
    .from('rooms')
    .select('id, name, member_limit, creator_id, invite_token')
    .eq('id', roomId)
    .maybeSingle()
  if (error) throw error
  if (data === null) return null
  const room = roomRowSchema.parse(data)
  const members = await listMembers([room.roomId])
  return { ...room, members: members.get(room.roomId) ?? [] }
}

/** Creates a room with the user as its creator and owner; returns its id. */
export async function createRoom(input: CreateRoomInput): Promise<string> {
  const { data, error } = await supabase.rpc('create_room', {
    p_name: input.name,
    p_member_limit: input.memberLimit,
  })
  if (error) fail(error)
  return z.uuid().parse(data)
}

/** The room behind an invite token (name; id only if already a member). */
export async function getInviteRoom(token: string): Promise<InviteRoom> {
  const { data, error } = await supabase.rpc('get_invite_room_name', { p_token: token })
  if (error) fail(error)
  return inviteRoomSchema.parse(data)
}

/** Joins by token; returns the room id (also when already a member, task 050 P3). */
export async function joinRoom(token: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_room', { p_token: token })
  if (error) fail(error)
  return z.uuid().parse(data)
}
