import { describe, expect, it } from 'vitest'
import { memberStatus, orderMembers, runningStudyMs, summaryCounts, type MemberStatus } from './memberStatus'

const MIN = 60_000
const running = { startedAt: 0, endedAt: null, pauses: [] }
const paused = { startedAt: 0, endedAt: null, pauses: [{ startedAt: 10 * MIN, endedAt: null }] }
const resumed = { startedAt: 0, endedAt: null, pauses: [{ startedAt: 10 * MIN, endedAt: 15 * MIN }] }
// Still readable for a minute after it ended (task 053, R1), but finished.
const justEnded = { startedAt: 0, endedAt: 20 * MIN, pauses: [] }

describe('memberStatus', () => {
  it('a running session is studying, with or without Presence (U4)', () => {
    expect(memberStatus(running, false)).toBe('studying')
    expect(memberStatus(running, true)).toBe('studying')
    expect(memberStatus(resumed, false)).toBe('studying')
  })

  it('an open pause is paused', () => {
    expect(memberStatus(paused, true)).toBe('paused')
  })

  it('a session that has ended is never studying, even inside the one-minute window', () => {
    expect(memberStatus(justEnded, true)).toBe('online')
    expect(memberStatus(justEnded, false)).toBe('offline')
  })

  it('without a session: Presence decides', () => {
    expect(memberStatus(undefined, true)).toBe('online')
    expect(memberStatus(undefined, false)).toBe('offline')
  })
})

describe('runningStudyMs', () => {
  it('counts the running session minus pauses at server now', () => {
    expect(runningStudyMs(resumed, 30 * MIN)).toBe(25 * MIN)
    expect(runningStudyMs(paused, 30 * MIN)).toBe(10 * MIN)
  })

  it('is 0 for an ended session or none', () => {
    expect(runningStudyMs(justEnded, 30 * MIN)).toBe(0)
    expect(runningStudyMs(undefined, 30 * MIN)).toBe(0)
  })
})

describe('orderMembers', () => {
  const compare = new Intl.Collator('tr', { sensitivity: 'base' }).compare
  const m = (userId: string, displayName: string, status: MemberStatus) => ({ userId, displayName, status })

  it('studying (paused included), then online, then offline; each by name, never by time (K4)', () => {
    const ordered = orderMembers(
      [
        m('1', 'Zeynep', 'offline'),
        m('2', 'Deniz', 'online'),
        m('3', 'Mert', 'studying'),
        m('4', 'Elif', 'paused'),
        m('5', 'Ali', 'offline'),
        m('6', 'Çağla', 'online'),
      ],
      compare,
    )
    expect(ordered.map((x) => x.displayName)).toEqual(['Elif', 'Mert', 'Çağla', 'Deniz', 'Ali', 'Zeynep'])
  })

  it('equal names keep a fixed order by id', () => {
    const ordered = orderMembers([m('b', 'Ece', 'online'), m('a', 'Ece', 'online')], compare)
    expect(ordered.map((x) => x.userId)).toEqual(['a', 'b'])
  })
})

describe('summaryCounts', () => {
  it('online from Presence; studying = running sessions, paused included', () => {
    expect(
      summaryCounts([
        { status: 'studying', online: false },
        { status: 'paused', online: true },
        { status: 'online', online: true },
        { status: 'offline', online: false },
      ]),
    ).toEqual({ online: 2, members: 4, studying: 2 })
  })
})
