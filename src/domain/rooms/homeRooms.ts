import { orderMembers, type MemberStatus, type StatusMember } from './memberStatus'
import { MEMBER_LINES_MAX, sortByName } from './roomList'

// Which rooms and member lines the live room cards show (P3-09, task 062; report 047 §2.6,
// UI_UX.md §2.2 and §2.5). Home: at most three rooms, the ones where someone other than the
// viewer is studying first, then the ones where someone else is online, then the rest, each
// group by name (U7, Q9 (a); never by time, K4); in a room at most three lines, only members
// who are studying or online, never the viewer (Q2 (a), Q3 (a)). The Rooms page keeps its
// order by name and shows four lines of every member, the viewer included (Q4 (a)).
// Pure TypeScript (ADR-0002).

export const HOME_ROOMS_MAX = 3
export const HOME_LINES_MAX = 3

export type LiveMember = StatusMember

export type LiveRoom<M extends LiveMember> = { id: string; name: string; members: readonly M[] }

const isStudying = (status: MemberStatus) => status === 'studying' || status === 'paused'

/**
 * Whether a line can show its status: a running session is known from the sessions, the viewer
 * is online, but "Online" or "Offline" of others only once Presence has synced (Q5 (a)).
 */
export function statusKnown(status: MemberStatus, isYou: boolean, synced: boolean): boolean {
  return synced || isYou || isStudying(status)
}

/** 0: someone else studies; 1: someone else is online; 2: nobody else is active. */
export function roomActivity(members: readonly LiveMember[], viewerId: string): 0 | 1 | 2 {
  const others = members.filter((m) => m.userId !== viewerId)
  if (others.some((m) => isStudying(m.status))) return 0
  if (others.some((m) => m.status === 'online')) return 1
  return 2
}

/** The rooms Home shows, in order, and how many are left out. */
export function homeRooms<M extends LiveMember, R extends LiveRoom<M>>(
  rooms: readonly R[],
  viewerId: string,
  compare: (a: string, b: string) => number,
): { shown: R[]; more: number } {
  const byName = sortByName(rooms, compare)
  const ordered = [0, 1, 2].flatMap((level) => byName.filter((room) => roomActivity(room.members, viewerId) === level))
  return { shown: ordered.slice(0, HOME_ROOMS_MAX), more: Math.max(0, ordered.length - HOME_ROOMS_MAX) }
}

/** A Home room's lines: others who are studying or online, studying first, then by name. */
export function homeLines<M extends LiveMember>(
  members: readonly M[],
  viewerId: string,
  compare: (a: string, b: string) => number,
): { shown: M[]; more: number } {
  const active = orderMembers(
    members.filter((m) => m.userId !== viewerId && m.status !== 'offline'),
    compare,
  )
  return { shown: active.slice(0, HOME_LINES_MAX), more: Math.max(0, active.length - HOME_LINES_MAX) }
}

/** A Rooms page card's lines: every member, studying, online, offline, each by name. */
export function roomCardLines<M extends LiveMember>(
  members: readonly M[],
  compare: (a: string, b: string) => number,
): { shown: M[]; more: number } {
  const ordered = orderMembers(members, compare)
  return { shown: ordered.slice(0, MEMBER_LINES_MAX), more: Math.max(0, ordered.length - MEMBER_LINES_MAX) }
}
