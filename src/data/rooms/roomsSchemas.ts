import '@/data/zodConfig'
import { z } from 'zod'
import { isSendable, trimMessage, type ChatMessage } from '@/domain/rooms/chatLog'
import type { RoomStatRow } from '@/domain/rooms/roomStats'
import { isIsoDate } from '@/domain/stats/calendarDate'
import type { TimerSession } from '@/domain/timer/elapsed'
import { timestamp } from '@/data/timer/timerSchemas'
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

/** The name field of the room settings dialog (task 058): the rule of create_room and rename_room. */
export const roomNameSchema = createRoomSchema.shape.name

/** The member limit field of the settings dialog: 1–20 and not below the member count. */
export function memberLimitSchema(memberCount: number) {
  return createRoomSchema.shape.memberLimit.refine((limit) => limit >= memberCount, {
    message: 'member_limit_below_count',
  })
}

/** leave_room's answer: the room was deleted when the last member left (ADR-0041). */
export const leaveResultSchema = z.enum(['left', 'room_deleted'])
export type LeaveResult = z.infer<typeof leaveResultSchema>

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

/** An open membership row of a room; joined_at is read for the live part of the time card. */
export const memberRowSchema = z.object({
  room_id: z.uuid(),
  user_id: z.uuid(),
  role: roomRoleSchema,
  joined_at: timestamp,
})

export const profileNameRowSchema = z.object({ user_id: z.uuid(), display_name: z.string() })

/** A current member of a room, by display name (former members are never listed, ADR-0014). */
export type RoomMember = {
  userId: string
  displayName: string
  role: RoomRole
  /** Start of the current membership (epoch ms); never shown (U13), used for clipping. */
  joinedAt: number
}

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

// ---- Room page (P3-07, task 057) ----

/** A member's running session with its pauses (roommate policy, K17); no mode, course or task. */
export const liveSessionRowSchema = z
  .object({
    id: z.uuid(),
    user_id: z.uuid(),
    started_at: timestamp,
    ended_at: timestamp.nullable(),
    session_pauses: z.array(z.object({ started_at: timestamp, ended_at: timestamp.nullable() })),
  })
  .transform((row): LiveSession => ({
    userId: row.user_id,
    session: {
      startedAt: row.started_at,
      endedAt: row.ended_at,
      pauses: row.session_pauses
        .map((p) => ({ startedAt: p.started_at, endedAt: p.ended_at }))
        .sort((a, b) => a.startedAt - b.startedAt),
    },
  }))
export type LiveSession = { userId: string; session: TimerSession }

const count = z.number().int().nonnegative()

/** get_room_stats (DATABASE.md §5.8): one row per day and kind; user_id only for 'member'. */
export const roomStatsSchema = z.array(
  z
    .object({
      day: z.string().refine(isIsoDate, { message: 'invalid date' }),
      kind: z.enum(['member', 'former', 'shared']),
      user_id: z.uuid().nullable(),
      study_seconds: count,
      minutes: count,
    })
    .transform(
      (row): RoomStatRow => ({
        day: row.day,
        kind: row.kind,
        userId: row.user_id,
        studySeconds: row.study_seconds,
        minutes: row.minutes,
      }),
    ),
)

/** A room_messages row; the raw created_at is kept as the keyset cursor. */
export const chatMessageRowSchema = z
  .object({ id: z.uuid(), user_id: z.uuid(), body: z.string(), created_at: z.string() })
  .transform((row, ctx): ChatMessage => {
    const ms = Date.parse(row.created_at)
    if (Number.isNaN(ms)) {
      ctx.addIssue({ code: 'custom', message: 'invalid timestamp' })
      return z.NEVER
    }
    return { id: row.id, userId: row.user_id, body: row.body, createdAt: ms, cursor: row.created_at }
  })

/** The chat field: trimmed like the database, 1–500 characters, not only whitespace (X2). */
export const messageBodySchema = z
  .string()
  .transform(trimMessage)
  .refine(isSendable, { message: 'invalid_message' })
