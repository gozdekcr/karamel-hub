import { describe, expect, it } from 'vitest'
import {
  arrivedFromOthers,
  chatAuthor,
  isSendable,
  localDay,
  mergeMessages,
  messageLength,
  newerFrom,
  NEWER_OVERLAP_MS,
  trimMessage,
  withDaySeparators,
  type ChatMessage,
} from './chatLog'

const msg = (id: string, createdAt: number, userId = 'u1'): ChatMessage => ({
  id,
  userId,
  body: id,
  createdAt,
  cursor: new Date(createdAt).toISOString(),
})

describe('message length (as the database counts it)', () => {
  it('trims spaces only, like btrim', () => {
    expect(trimMessage('  hi  ')).toBe('hi')
    expect(trimMessage('\nhi\n')).toBe('\nhi\n')
  })

  it('counts code points', () => {
    expect(messageLength('🐈🐈')).toBe(2)
    expect(messageLength(`  ${'a'.repeat(500)}  `)).toBe(500)
  })

  it('1–500 characters and not only whitespace', () => {
    expect(isSendable('a')).toBe(true)
    expect(isSendable('a'.repeat(500))).toBe(true)
    expect(isSendable('a'.repeat(501))).toBe(false)
    expect(isSendable('🐈'.repeat(500))).toBe(true)
    expect(isSendable('   ')).toBe(false)
    expect(isSendable('\n\n')).toBe(false)
    expect(isSendable('')).toBe(false)
  })
})

describe('mergeMessages', () => {
  it('oldest first, each id once (the later copy wins)', () => {
    const merged = mergeMessages([msg('b', 2), msg('a', 1)], [msg('b', 2), msg('c', 3)])
    expect(merged.map((m) => m.id)).toEqual(['a', 'b', 'c'])
  })

  it('equal times are ordered by the exact timestamp, then the id', () => {
    const early = { ...msg('z', 5), cursor: '2026-12-05T10:00:00.000001+00:00' }
    const late = { ...msg('a', 5), cursor: '2026-12-05T10:00:00.000002+00:00' }
    expect(mergeMessages([late, early]).map((m) => m.id)).toEqual(['z', 'a'])
    expect(mergeMessages([msg('y', 5), msg('x', 5)]).map((m) => m.id)).toEqual(['x', 'y'])
  })
})

describe('newerFrom (Q4 (a))', () => {
  it('the latest held message minus the overlap', () => {
    expect(newerFrom([msg('a', 50_000), msg('b', 20_000)])).toBe(50_000 - NEWER_OVERLAP_MS)
  })

  it('nothing held: no start', () => {
    expect(newerFrom([])).toBeNull()
  })
})

describe('chatAuthor (Q3 (a))', () => {
  const members = new Set(['me', 'elif'])
  it('you, a current member of this room, or a former member', () => {
    expect(chatAuthor('me', 'me', members)).toBe('you')
    expect(chatAuthor('elif', 'me', members)).toBe('member')
    // Still readable through another shared room, but not a member here.
    expect(chatAuthor('mert', 'me', members)).toBe('former')
  })
})

describe('day separators (display only, U8)', () => {
  // 2026-12-04 21:30 UTC is 2026-12-05 00:30 in Istanbul (UTC+3).
  const late = Date.UTC(2026, 11, 4, 21, 30)
  const earlier = Date.UTC(2026, 11, 4, 20, 30)

  it('the local day in the saved timezone', () => {
    expect(localDay(late, 'Europe/Istanbul')).toBe('2026-12-05')
    expect(localDay(late, 'UTC')).toBe('2026-12-04')
  })

  it('a separator before the first message of each day', () => {
    const items = withDaySeparators([msg('a', earlier), msg('b', late)], 'Europe/Istanbul')
    expect(items.map((i) => (i.kind === 'day' ? i.day : i.message.id))).toEqual(['2026-12-04', 'a', '2026-12-05', 'b'])
    const utc = withDaySeparators([msg('a', earlier), msg('b', late)], 'UTC')
    expect(utc.map((i) => (i.kind === 'day' ? i.day : i.message.id))).toEqual(['2026-12-04', 'a', 'b'])
  })
})

describe('arrivedFromOthers (U11)', () => {
  const seen = new Set(['a', 'b'])
  it("others' new messages only: not own, not older pages, not already seen", () => {
    const messages = [msg('old', 1, 'elif'), msg('a', 10, 'elif'), msg('b', 20, 'me'), msg('c', 30, 'elif'), msg('d', 31, 'me')]
    expect(arrivedFromOthers(messages, seen, 20, 'me').map((m) => m.id)).toEqual(['c'])
  })

  it('nothing on the first load', () => {
    expect(arrivedFromOthers([msg('a', 1, 'elif')], new Set(), null, 'me')).toEqual([])
  })
})
