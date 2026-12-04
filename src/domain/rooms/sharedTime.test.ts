import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { sharedMs, studySpans } from './sharedTime'

// The shared cases (ADR-0029): the same file generates the pgTAP test of private.shared_ranges.

type CaseSession = { start: string; end: string; pauses?: { start: string; end: string | null }[] }
type SharedCase = { name: string; users: CaseSession[][]; sharedSeconds: number }

// Read from the file (not imported): it lives outside src/, next to the pgTAP generator's input.
const shared = JSON.parse(
  readFileSync(new URL('../../../tests/shared-cases/room-shared-time.json', import.meta.url), 'utf8'),
) as { cases: SharedCase[] }

const ms = (iso: string) => Date.parse(iso)
const toSession = (s: CaseSession) => ({
  startedAt: ms(s.start),
  endedAt: ms(s.end),
  pauses: (s.pauses ?? []).map((p) => ({ startedAt: ms(p.start), endedAt: p.end === null ? null : ms(p.end) })),
})

describe('sharedMs: shared cases (tests/shared-cases/room-shared-time.json)', () => {
  it('has cases', () => {
    expect(shared.cases.length).toBeGreaterThan(10)
  })
  it.each(shared.cases)('$name', (c) => {
    const people = c.users.map((sessions) => sessions.flatMap((s) => studySpans(toSession(s), -Infinity, Infinity)))
    expect(sharedMs(people)).toBe(c.sharedSeconds * 1000)
  })
})

describe('studySpans', () => {
  const session = { startedAt: 0, endedAt: 100, pauses: [{ startedAt: 20, endedAt: 40 }] }

  it('removes pauses', () => {
    expect(studySpans(session, -Infinity, Infinity)).toEqual([
      { start: 0, end: 20 },
      { start: 40, end: 100 },
    ])
  })

  it('clips to [from, to), pauses included', () => {
    expect(studySpans(session, 30, 90)).toEqual([{ start: 40, end: 90 }])
    expect(studySpans(session, 100, 200)).toEqual([])
  })

  it('a running session and an open pause end at `to`', () => {
    expect(studySpans({ startedAt: 0, endedAt: null, pauses: [{ startedAt: 50, endedAt: null }] }, 0, 80)).toEqual([
      { start: 0, end: 50 },
    ])
  })

  it('ignores pauses outside the session and overlapping pauses', () => {
    const s = {
      startedAt: 10,
      endedAt: 100,
      pauses: [
        { startedAt: 0, endedAt: 20 },
        { startedAt: 50, endedAt: 70 },
        { startedAt: 60, endedAt: 80 },
      ],
    }
    expect(studySpans(s, -Infinity, Infinity)).toEqual([
      { start: 20, end: 50 },
      { start: 80, end: 100 },
    ])
  })
})

describe('sharedMs', () => {
  it('a person with overlapping spans still counts once', () => {
    expect(sharedMs([[{ start: 0, end: 10 }, { start: 5, end: 15 }]])).toBe(0)
  })
})
