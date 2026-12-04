import { describe, expect, it } from 'vitest'
import { roomTotals, type RoomStatRow, type TodayBounds } from './roomStats'

const MIN = 60_000
const range = { from: '2026-11-30', to: '2026-12-06' }
// Today: 2026-12-03, starting at t = 0 (epoch ms only matter relative to it).
const today: TodayBounds = { day: '2026-12-03', dayStartedAt: 0, dayEndsAt: 1440 * MIN }

const row = (day: string, kind: RoomStatRow['kind'], userId: string | null, seconds: number): RoomStatRow => ({
  day,
  kind,
  userId,
  studySeconds: seconds,
  minutes: Math.floor(seconds / 60),
})

const rows: RoomStatRow[] = [
  row('2026-12-01', 'member', 'a', 3000),
  row('2026-12-01', 'member', 'b', 1830),
  row('2026-12-01', 'former', null, 600),
  row('2026-12-01', 'shared', null, 1200),
  row('2026-12-03', 'member', 'a', 90), // 1 min 30 s finished today
  row('2026-12-03', 'shared', null, 30),
  row('2026-12-03', 'former', null, 120),
  row('2026-11-29', 'member', 'a', 6000), // outside the range
]

describe('roomTotals', () => {
  it('sums daily minutes without live sessions (K2: rounded per day)', () => {
    expect(roomTotals(rows, range, today, [], 10 * MIN)).toEqual({
      members: { a: 51, b: 30 },
      formerMinutes: 12,
      sharedMinutes: 20,
      totalMinutes: 93,
    })
  })

  it('adds the running sessions of today; shared time only among them (K18)', () => {
    const live = [
      { userId: 'a', joinedAt: -1000 * MIN, session: { startedAt: 2 * MIN, endedAt: null, pauses: [] } },
      // b joined today at 5 min; the session started before: counted from joining.
      { userId: 'b', joinedAt: 5 * MIN, session: { startedAt: 1 * MIN, endedAt: null, pauses: [] } },
      // c started yesterday: counted from today's start, minus the open pause.
      {
        userId: 'c',
        joinedAt: -1000 * MIN,
        session: { startedAt: -30 * MIN, endedAt: null, pauses: [{ startedAt: 8 * MIN, endedAt: null }] },
      },
    ]
    const now = 10 * MIN + 30_000
    const totals = roomTotals(rows, range, today, live, now)
    // a: 50 (Dec 1) + floor((90 s + 8 min 30 s) / 60) = 50 + 10; b: 30 + floor(5.5) = 35;
    // c: floor(8 min) = 8. Shared live: a with c from 2:00 to 8:00, a with b from 5:00 to
    // 10:30 → at least two from 2:00 to 10:30 = 8.5 min; plus 30 s from SQL → 9; plus 20 on Dec 1.
    expect(totals).toEqual({
      members: { a: 60, b: 35, c: 8 },
      formerMinutes: 12,
      sharedMinutes: 29,
      totalMinutes: 115,
    })
  })

  it('a session with ended_at set is finished: no live part', () => {
    const live = [{ userId: 'b', joinedAt: 0, session: { startedAt: 0, endedAt: 5 * MIN, pauses: [] } }]
    expect(roomTotals(rows, range, today, live, 10 * MIN).members).toEqual({ a: 51, b: 30 })
  })

  it('no live part when today is outside the range', () => {
    const past = { from: '2026-11-23', to: '2026-11-29' }
    const live = [{ userId: 'a', joinedAt: 0, session: { startedAt: 0, endedAt: null, pauses: [] } }]
    expect(roomTotals(rows, past, today, live, 10 * MIN)).toEqual({
      members: { a: 100 },
      formerMinutes: 0,
      sharedMinutes: 0,
      totalMinutes: 100,
    })
  })

  it('the live part stops at the end of today', () => {
    const live = [{ userId: 'b', joinedAt: 0, session: { startedAt: 1430 * MIN, endedAt: null, pauses: [] } }]
    expect(roomTotals(rows, range, today, live, 1500 * MIN).members.b).toBe(30 + 10)
  })
})
