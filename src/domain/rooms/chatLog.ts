// Room chat (UI_UX.md §2.6; report 047 §3.3; task 057). Messages are plain text (X1), 1–500
// characters after the database's btrim (spaces only, DATABASE.md §1.4). The client keeps
// the latest 50 and loads older ones on request (U12). A Realtime event only triggers a query
// for messages newer than the latest one held, minus an overlap (Q4 (a)): created_at is set
// when a row is inserted, but rows become visible when their transaction commits, so a
// message can appear with a slightly earlier created_at than one already held. The overlap
// covers that; duplicates are removed by id. Pure TypeScript (ADR-0002).

export const MESSAGE_MAX = 500
export const CHAT_PAGE_SIZE = 50
export const NEWER_OVERLAP_MS = 10_000

export type ChatMessage = {
  id: string
  userId: string
  body: string
  /** Epoch ms, for display and ordering. */
  createdAt: number
  /** The database's timestamp as sent (microseconds), for exact keyset cursors. */
  cursor: string
}

/** The text as the database stores it: btrim removes spaces only. */
export function trimMessage(body: string): string {
  return body.replace(/^ +| +$/g, '')
}

/** Length as PostgreSQL's char_length counts it (code points), after trimming. */
export function messageLength(body: string): number {
  return Array.from(trimMessage(body)).length
}

/** Sendable: 1–500 characters, and not only whitespace (stricter than the database). */
export function isSendable(body: string): boolean {
  const length = messageLength(body)
  return length >= 1 && length <= MESSAGE_MAX && body.trim() !== ''
}

function byTime(a: ChatMessage, b: ChatMessage): number {
  return a.createdAt - b.createdAt || (a.cursor < b.cursor ? -1 : a.cursor > b.cursor ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/** All messages once, oldest first. */
export function mergeMessages(...lists: readonly (readonly ChatMessage[])[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>()
  for (const list of lists) for (const message of list) byId.set(message.id, message)
  return [...byId.values()].sort(byTime)
}

/** Where the "newer" query starts: the latest message held, minus the overlap. */
export function newerFrom(messages: readonly ChatMessage[]): number | null {
  if (messages.length === 0) return null
  return Math.max(...messages.map((m) => m.createdAt)) - NEWER_OVERLAP_MS
}

export type ChatAuthor = 'you' | 'member' | 'former'

/**
 * The author's label (Q3 (a)): a name only for a current member of **this** room. Someone who
 * left is "Former member" here, even if they still share another room with the viewer and
 * their profile is readable (ADR-0014; visibility row V2).
 */
export function chatAuthor(authorId: string, viewerId: string, currentMemberIds: ReadonlySet<string>): ChatAuthor {
  if (authorId === viewerId && currentMemberIds.has(viewerId)) return 'you'
  return currentMemberIds.has(authorId) ? 'member' : 'former'
}

/** The calendar day of an instant in a timezone (display only, U8), as YYYY-MM-DD. */
export function localDay(at: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

export type ChatItem = { kind: 'day'; day: string; at: number } | { kind: 'message'; message: ChatMessage }

/** Messages with a day separator before the first message of each day in the timezone. */
export function withDaySeparators(messages: readonly ChatMessage[], timeZone: string): ChatItem[] {
  const items: ChatItem[] = []
  let current: string | null = null
  for (const message of messages) {
    const day = localDay(message.createdAt, timeZone)
    if (day !== current) {
      items.push({ kind: 'day', day, at: message.createdAt })
      current = day
    }
    items.push({ kind: 'message', message })
  }
  return items
}

/**
 * Messages from others that arrived since the last look: newer than the newest message seen
 * before, and not seen. Older pages ("Load older") and the viewer's own messages are never
 * announced (U11).
 */
export function arrivedFromOthers(
  messages: readonly ChatMessage[],
  seenIds: ReadonlySet<string>,
  newestSeenAt: number | null,
  viewerId: string,
): ChatMessage[] {
  if (newestSeenAt === null) return []
  return messages.filter((m) => !seenIds.has(m.id) && m.createdAt >= newestSeenAt && m.userId !== viewerId)
}
