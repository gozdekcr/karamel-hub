import { describe, expect, it } from 'vitest'
import { STREAK_DAY_MINUTES, streakDayProgress } from './streakRing'

describe('streakDayProgress', () => {
  it('uses the 25 minutes of ADR-0022', () => {
    expect(STREAK_DAY_MINUTES).toBe(25)
  })

  it('shows the ✓ at exactly 25 minutes, not at 24', () => {
    expect(streakDayProgress(24)).toEqual({ progress: 24 / 25, counted: false })
    expect(streakDayProgress(25)).toEqual({ progress: 1, counted: true })
  })

  it('caps the ring at full and keeps the ✓ above 25 minutes', () => {
    expect(streakDayProgress(90)).toEqual({ progress: 1, counted: true })
  })

  it('is empty at 0 and never negative', () => {
    expect(streakDayProgress(0)).toEqual({ progress: 0, counted: false })
    expect(streakDayProgress(-3)).toEqual({ progress: 0, counted: false })
  })
})
