import { elapsedStudyMs, isPaused, type TimerSession } from '@/domain/timer/elapsed'

// Live status of the room page's members (UI_UX.md §2.6; report 047 §2.4, §3.1; task 057).
// "Studying" and "Paused" come from the member's running session (RLS, K17), never from
// Presence (T7); "Online" comes from Presence. A member studying with the app closed still
// shows Studying (U4). A session with ended_at set is finished, even while the one-minute
// roommate window still lets it be read (ADR-0039 item 7 note): it never shows as studying.
// Pure TypeScript (ADR-0002).

export type MemberStatus = 'studying' | 'paused' | 'online' | 'offline'

export function memberStatus(session: TimerSession | undefined, online: boolean): MemberStatus {
  if (session && session.endedAt === null) return isPaused(session) ? 'paused' : 'studying'
  return online ? 'online' : 'offline'
}

/** Study time of the running session at `now` (server time); 0 when not studying. */
export function runningStudyMs(session: TimerSession | undefined, now: number): number {
  return session && session.endedAt === null ? elapsedStudyMs(session, now) : 0
}

/** Groups in display order: studying (a paused session is still running), online, offline. */
const GROUP: Record<MemberStatus, number> = { studying: 0, paused: 0, online: 1, offline: 2 }

export type StatusMember = { userId: string; displayName: string; status: MemberStatus }

/** Studying, online, offline; inside a group by display name, never by time (K4). */
export function orderMembers<T extends StatusMember>(
  members: readonly T[],
  compare: (a: string, b: string) => number,
): T[] {
  return [...members].sort(
    (a, b) =>
      GROUP[a.status] - GROUP[b.status] ||
      compare(a.displayName, b.displayName) ||
      (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0),
  )
}

export type SummaryCounts = { online: number; members: number; studying: number }

/**
 * The live summary "4 of 5 online · 3 studying": online = members with Presence, studying =
 * members with a running session (paused included, so a Pomodoro break does not change it).
 */
export function summaryCounts(members: readonly { status: MemberStatus; online: boolean }[]): SummaryCounts {
  return {
    online: members.filter((m) => m.online).length,
    members: members.length,
    studying: members.filter((m) => m.status === 'studying' || m.status === 'paused').length,
  }
}
