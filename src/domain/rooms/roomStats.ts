import type { DateRange, IsoDate } from '@/domain/stats/calendarDate'
import { wholeMinutes, type TimerSession } from '@/domain/timer/elapsed'
import { sharedMs, studySpans } from './sharedTime'

// Room statistics for the Time card (ADR-0039; task 054). SQL (get_room_stats) gives, per
// day in the viewer's timezone, the finished study seconds of each current member, of all
// former members together, and the shared time. This adds the running sessions' part of
// today, as the personal statistics do (ADR-0036; task 054-v2, S5 (a)): each running session
// counts from the latest of its start, the member's current joined_at and today's start
// (from get_today), to `now` (server time); live shared time comes from the running sessions
// only (K18). No midnight arithmetic here. A session with ended_at set is finished even if it
// is still readable (the one-minute window, task 053): SQL counts it after a refetch.

export type RoomStatKind = 'member' | 'former' | 'shared'

/** One row of get_room_stats. */
export type RoomStatRow = {
  day: IsoDate
  kind: RoomStatKind
  /** The current member; null for 'former' and 'shared'. */
  userId: string | null
  studySeconds: number
  minutes: number
}

/** A current member's running session, with the start of their current membership. */
export type LiveMemberSession = {
  userId: string
  joinedAt: number
  session: TimerSession
}

/** Today in the viewer's timezone, from get_today (epoch ms). */
export type TodayBounds = { day: IsoDate; dayStartedAt: number; dayEndsAt: number }

export type RoomTotals = {
  /** Minutes per current member (by user id); only members with time. */
  members: Record<string, number>
  formerMinutes: number
  sharedMinutes: number
  /** Members plus former members (ADR-0005); never summed across rooms. */
  totalMinutes: number
}

/**
 * Totals of the range: the sum of daily minutes (K2), with today's minutes recomputed from
 * SQL's seconds plus the live part when today is inside the range.
 */
export function roomTotals(
  rows: readonly RoomStatRow[],
  range: DateRange,
  today: TodayBounds,
  live: readonly LiveMemberSession[],
  now: number,
): RoomTotals {
  const todayInRange = today.day >= range.from && today.day <= range.to
  const liveMs = new Map<string, number>()
  const livePeople: ReturnType<typeof studySpans>[] = []
  if (todayInRange) {
    for (const { userId, joinedAt, session } of live) {
      if (session.endedAt !== null) continue
      const spans = studySpans(session, Math.max(joinedAt, today.dayStartedAt), Math.min(now, today.dayEndsAt))
      livePeople.push(spans)
      liveMs.set(userId, (liveMs.get(userId) ?? 0) + spans.reduce((sum, s) => sum + s.end - s.start, 0))
    }
  }

  const members: Record<string, number> = {}
  let formerMinutes = 0
  let sharedMinutes = 0
  const todaySeconds = new Map<string, number>() // key: user id, or '' for shared
  for (const row of rows) {
    if (row.day < range.from || row.day > range.to) continue
    if (todayInRange && row.day === today.day && row.kind !== 'former') {
      todaySeconds.set(row.userId ?? '', row.studySeconds)
      continue
    }
    if (row.kind === 'member' && row.userId) members[row.userId] = (members[row.userId] ?? 0) + row.minutes
    else if (row.kind === 'former') formerMinutes += row.minutes
    else if (row.kind === 'shared') sharedMinutes += row.minutes
  }

  if (todayInRange) {
    const userIds = new Set([...todaySeconds.keys()].filter((id) => id !== ''))
    for (const id of liveMs.keys()) userIds.add(id)
    for (const id of userIds) {
      const minutes = wholeMinutes((todaySeconds.get(id) ?? 0) * 1000 + (liveMs.get(id) ?? 0))
      members[id] = (members[id] ?? 0) + minutes
    }
    sharedMinutes += wholeMinutes((todaySeconds.get('') ?? 0) * 1000 + sharedMs(livePeople))
  }

  for (const id of Object.keys(members)) if (members[id] === 0) delete members[id]
  const totalMinutes = Object.values(members).reduce((sum, m) => sum + m, 0) + formerMinutes
  return { members, formerMinutes, sharedMinutes, totalMinutes }
}
