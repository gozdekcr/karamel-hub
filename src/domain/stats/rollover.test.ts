import { describe, expect, it } from 'vitest'
import { ROLLOVER_MARGIN_MS, ROLLOVER_RETRY_MS, rolloverDelay } from './rollover'

const midnight = Date.UTC(2026, 11, 3, 21, 0, 0) // 2026-12-04 00:00 in Istanbul

describe('rolloverDelay (task 038-v2)', () => {
  it('waits until the end of the day plus a margin', () => {
    expect(rolloverDelay(midnight, midnight - 60_000)).toBe(60_000 + ROLLOVER_MARGIN_MS)
  })

  it('one millisecond before midnight: just the margin left', () => {
    expect(rolloverDelay(midnight, midnight - 1)).toBe(1 + ROLLOVER_MARGIN_MS)
  })

  it('a 25-hour day (DST change) is just a longer wait: the bounds come from SQL', () => {
    const start = midnight - 25 * 3_600_000
    expect(rolloverDelay(midnight, start)).toBe(25 * 3_600_000 + ROLLOVER_MARGIN_MS)
  })

  it('already over (exactly at midnight or later): retries after a minute, never at once', () => {
    expect(rolloverDelay(midnight, midnight)).toBe(ROLLOVER_RETRY_MS)
    expect(rolloverDelay(midnight, midnight + 5_000)).toBe(ROLLOVER_RETRY_MS)
    expect(ROLLOVER_RETRY_MS).toBeGreaterThanOrEqual(60_000)
  })
})
