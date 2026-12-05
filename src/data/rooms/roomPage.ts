import '@/data/zodConfig'
import { z } from 'zod'
import { CHAT_PAGE_SIZE, type ChatMessage } from '@/domain/rooms/chatLog'
import type { RoomStatRow } from '@/domain/rooms/roomStats'
import type { DateRange } from '@/domain/stats/calendarDate'
import { ApiError, mapApiError } from '@/data/apiErrors'
import { supabase } from '@/data/supabase'
import {
  chatMessageRowSchema,
  liveSessionRowSchema,
  messageBodySchema,
  roomStatsSchema,
  type LiveSession,
} from './roomsSchemas'

// Data of the room page (P3-07, task 057; UI_UX.md §2.6). Roommates' rows are read through the
// roommate policies, but every query still names exactly what it wants (task 049): the
// members' user ids, open sessions only (a session that ended is readable for one more
// minute, task 053), and the room's id.

/** The running sessions of these users, with their pauses (K17). */
export async function listLiveSessions(userIds: readonly string[]): Promise<LiveSession[]> {
  if (userIds.length === 0) return []
  const { data, error } = await supabase
    .from('sessions')
    .select('id, user_id, started_at, ended_at, session_pauses(started_at, ended_at)')
    .in('user_id', userIds)
    .is('ended_at', null)
  if (error) throw error
  return z.array(liveSessionRowSchema).parse(data)
}

/**
 * Finished study per day of the range in the viewer's timezone (DATABASE.md §5.8). A former
 * member or a deleted room answers not_room_member, thrown as an ApiError; the page learns
 * about the end of the membership through the user channel.
 */
export async function getRoomStats(roomId: string, range: DateRange): Promise<RoomStatRow[]> {
  const { data, error } = await supabase.rpc('get_room_stats', {
    p_room_id: roomId,
    p_from: range.from,
    p_to: range.to,
  })
  if (error) throw new ApiError(mapApiError(error))
  return roomStatsSchema.parse(data)
}

const MESSAGE_COLUMNS = 'id, user_id, body, created_at'

/** A PostgREST filter value in double quotes (a timestamp has '.', ':' and '+'). */
function quoted(value: string): string {
  return `"${value.replace(/["\\]/g, '\\$&')}"`
}

export type OlderCursor = { cursor: string; id: string }

/**
 * One page of the room's chat, oldest first: the latest CHAT_PAGE_SIZE messages, or those just
 * before `before` (keyset on the index (room_id, created_at desc, id desc), U12).
 */
export async function listMessages(roomId: string, before: OlderCursor | null): Promise<ChatMessage[]> {
  let query = supabase.from('room_messages').select(MESSAGE_COLUMNS).eq('room_id', roomId)
  if (before) {
    const at = quoted(before.cursor)
    query = query.or(`created_at.lt.${at},and(created_at.eq.${at},id.lt.${before.id})`)
  }
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(CHAT_PAGE_SIZE)
  if (error) throw error
  return z.array(chatMessageRowSchema).parse(data).reverse()
}

/** Messages from `from` (epoch ms, server time) on, oldest first; at most 100 (Q4 (a)). */
export async function listMessagesSince(roomId: string, from: number): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('room_messages')
    .select(MESSAGE_COLUMNS)
    .eq('room_id', roomId)
    .gte('created_at', new Date(from).toISOString())
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(100)
  if (error) throw error
  return z.array(chatMessageRowSchema).parse(data).reverse()
}

/** Sends a message as the signed-in user (user_id and created_at are set by the database). */
export async function sendMessage(roomId: string, body: string): Promise<ChatMessage> {
  const text = messageBodySchema.parse(body)
  const { data, error } = await supabase
    .from('room_messages')
    .insert({ room_id: roomId, body: text })
    .select(MESSAGE_COLUMNS)
    .single()
  if (error) throw error
  return chatMessageRowSchema.parse(data)
}
