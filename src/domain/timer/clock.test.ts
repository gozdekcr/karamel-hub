import { describe, expect, it } from 'vitest'
import { elapsedStudyMs } from './elapsed'
import { bestOffset, offsetFromSample, serverNow } from './clock'

const SERVER = Date.UTC(2026, 11, 1, 9, 0)

describe('offsetFromSample', () => {
  it('is 0 when the clocks agree', () => {
    expect(offsetFromSample({ sentAt: SERVER - 100, receivedAt: SERVER + 100, serverTime: SERVER })).toBe(0)
  })

  it('is positive when the local clock is behind', () => {
    // Local clock 3 minutes behind; 200 ms round trip.
    const local = SERVER - 180_000
    expect(offsetFromSample({ sentAt: local - 100, receivedAt: local + 100, serverTime: SERVER })).toBe(180_000)
  })

  it('is negative when the local clock is ahead', () => {
    const local = SERVER + 90_000
    expect(offsetFromSample({ sentAt: local - 50, receivedAt: local + 50, serverTime: SERVER })).toBe(-90_000)
  })

  it('places the server time in the middle of the round trip', () => {
    // Sent at 0, answered at 1000 (local); the server said 600: offset 100.
    expect(offsetFromSample({ sentAt: 0, receivedAt: 1000, serverTime: 600 })).toBe(100)
  })
})

describe('bestOffset', () => {
  it('uses the sample with the shortest round trip', () => {
    const slow = { sentAt: 0, receivedAt: 4000, serverTime: 5000 } // offset 3000, ±2000
    const fast = { sentAt: 10_000, receivedAt: 10_100, serverTime: 11_050 } // offset 1000, ±50
    expect(bestOffset([slow, fast])).toBe(1000)
    expect(bestOffset([fast, slow])).toBe(1000)
  })

  it('ignores samples where the local clock jumped backwards, and falls back to 0', () => {
    expect(bestOffset([{ sentAt: 5000, receivedAt: 1000, serverTime: 3000 }])).toBe(0)
    expect(bestOffset([])).toBe(0)
  })
})

describe('serverNow', () => {
  it('corrects the local clock, so elapsed time is right even with a wrong local clock', () => {
    // The session started at 09:00 server time. The laptop clock is 7 minutes ahead.
    const session = { startedAt: SERVER, endedAt: null, pauses: [] }
    const localNow = SERVER + 10 * 60_000 + 7 * 60_000 // really 09:10, laptop says 09:17
    const offset = -7 * 60_000
    expect(elapsedStudyMs(session, localNow)).toBe(17 * 60_000) // wrong without the offset
    expect(elapsedStudyMs(session, serverNow(localNow, offset))).toBe(10 * 60_000)
  })
})
