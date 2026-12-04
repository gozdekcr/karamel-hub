import { z } from 'zod'
import {
  MEMBER_LIMIT_MAX,
  MEMBER_LIMIT_MIN,
  ROOM_NAME_MAX,
  roomNameLength,
  trimRoomName,
} from '@/domain/rooms/roomList'

// Rooms (P3-06, task 055; DATABASE.md §5.5). Input checks mirror create_room, so most mistakes
// are shown before a call; the database checks again.

export const roomRoleSchema = z.enum(['owner', 'member'])
export type RoomRole = z.infer<typeof roomRoleSchema>

/** The create-room form; error messages are the API's codes, so one text serves both. */
export const createRoomSchema = z.object({
  name: z
    .string()
    .transform(trimRoomName)
    .refine((name) => roomNameLength(name) >= 1 && roomNameLength(name) <= ROOM_NAME_MAX, {
      message: 'invalid_room_name',
    }),
  memberLimit: z
    .number({ message: 'invalid_member_limit' })
    .int({ message: 'invalid_member_limit' })
    .min(MEMBER_LIMIT_MIN, { message: 'invalid_member_limit' })
    .max(MEMBER_LIMIT_MAX, { message: 'invalid_member_limit' }),
})
export type CreateRoomInput = z.infer<typeof createRoomSchema>

/** One of the user's own open memberships with its room (room_memberships → rooms). */
export const myMembershipRowSchema = z
  .object({
    id: z.uuid(),
    room_id: z.uuid(),
    role: roomRoleSchema,
    rooms: z.object({
      name: z.string(),
      member_limit: z.number().int(),
      creator_id: z.uuid(),
    }),
  })
  .transform((row) => ({
    membershipId: row.id,
    roomId: row.room_id,
    role: row.role,
    name: row.rooms.name,
    memberLimit: row.rooms.member_limit,
    creatorId: row.rooms.creator_id,
  }))
export type MyMembership = z.output<typeof myMembershipRowSchema>

export const memberRowSchema = z.object({ room_id: z.uuid(), user_id: z.uuid(), role: roomRoleSchema })

export const profileNameRowSchema = z.object({ user_id: z.uuid(), display_name: z.string() })

/** A current member of a room, by display name (former members are never listed, ADR-0014). */
export type RoomMember = { userId: string; displayName: string; role: RoomRole }

/** A card on the Rooms page; userId is the signed-in user (the membership's own user). */
export type RoomSummary = MyMembership & { userId: string; members: RoomMember[] }

/** The room page as built in P3-06 (task 055, S2 (a)); P3-07 adds live status, time and chat. */
export const roomRowSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    member_limit: z.number().int(),
    creator_id: z.uuid(),
    invite_token: z.string(),
  })
  .transform((row) => ({
    roomId: row.id,
    name: row.name,
    memberLimit: row.member_limit,
    creatorId: row.creator_id,
    inviteToken: row.invite_token,
  }))
export type RoomDetails = z.output<typeof roomRowSchema> & { members: RoomMember[] }

/** get_invite_room_name: the name, and the room id only for a current member (task 050, P2). */
export const inviteRoomSchema = z
  .array(z.object({ name: z.string(), room_id: z.uuid().nullable() }))
  .length(1)
  .transform(([row]) => ({ name: row!.name, roomId: row!.room_id }))
export type InviteRoom = z.output<typeof inviteRoomSchema>
