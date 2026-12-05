import '@/data/zodConfig'
import { z } from 'zod'
import { ApiError, mapApiError, type DatabaseErrorLike } from '@/data/apiErrors'
import { supabase } from '@/data/supabase'
import { leaveResultSchema, roomRoleSchema, type LeaveResult } from './roomsSchemas'

// The room settings calls (P3-08, task 058; DATABASE.md §5.5; ADR-0041). Every rule is checked
// in the database (P3-03 role functions, rename_room of task 058); errors come back as ApiError
// codes. Each call names its room, so nothing here reads data.

function fail(error: DatabaseErrorLike): never {
  throw new ApiError(mapApiError(error))
}

/** Owners rename the room; returns the stored (trimmed) name. */
export async function renameRoom(roomId: string, name: string): Promise<string> {
  const { data, error } = await supabase.rpc('rename_room', { p_room_id: roomId, p_name: name })
  if (error) fail(error)
  return z.string().parse(data)
}

/** Owners change the member limit; returns the new limit. */
export async function setMemberLimit(roomId: string, limit: number): Promise<number> {
  const { data, error } = await supabase.rpc('set_member_limit', { p_room_id: roomId, p_member_limit: limit })
  if (error) fail(error)
  return z.number().int().parse(data)
}

/** Owners make a new invite link; the old one stops at once (U3). */
export async function regenerateInviteLink(roomId: string): Promise<void> {
  const { error } = await supabase.rpc('regenerate_invite_link', { p_room_id: roomId })
  if (error) fail(error)
}

/** Owners make a member an owner, or take another owner's role (never the creator's). */
export async function setOwnerRole(roomId: string, userId: string, isOwner: boolean): Promise<'owner' | 'member'> {
  const { data, error } = await supabase.rpc('set_owner_role', {
    p_room_id: roomId,
    p_user_id: userId,
    p_is_owner: isOwner,
  })
  if (error) fail(error)
  return roomRoleSchema.parse(data)
}

/** An owner who does not hold the creator role becomes a member. */
export async function stepDown(roomId: string): Promise<void> {
  const { error } = await supabase.rpc('step_down', { p_room_id: roomId })
  if (error) fail(error)
}

/** Owners remove a member; the invite link is renewed too (task 052 Q1). */
export async function removeMember(roomId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_member', { p_room_id: roomId, p_user_id: userId })
  if (error) fail(error)
}

/** The creator-role holder hands the role over and stays an owner. */
export async function transferCreatorRole(roomId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('transfer_creator_role', { p_room_id: roomId, p_user_id: userId })
  if (error) fail(error)
}

/** Leaves the room; the creator-role holder names the successor. The last member deletes it. */
export async function leaveRoom(roomId: string, newCreatorId: string | null): Promise<LeaveResult> {
  const { data, error } = await supabase.rpc('leave_room', { p_room_id: roomId, p_new_creator_id: newCreatorId })
  if (error) fail(error)
  return leaveResultSchema.parse(data)
}

/** The creator-role holder deletes the room, after the dialog's confirmation (ADR-0041). */
export async function deleteRoom(roomId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_room', { p_room_id: roomId })
  if (error) fail(error)
}
