import { describe, expect, it } from 'vitest'
import { goalStatus } from './goals'

describe('goalStatus', () => {
  it('has nothing to evaluate without a goal', () => {
    expect(goalStatus(120, null)).toEqual({ kind: 'none' })
  })

  it('treats a goal that is not above 0 as no goal', () => {
    expect(goalStatus(10, 0)).toEqual({ kind: 'none' })
    expect(goalStatus(10, -5)).toEqual({ kind: 'none' })
  })

  it('is met at exactly the goal, not one minute below', () => {
    expect(goalStatus(59, 60)).toMatchObject({ kind: 'set', met: false })
    expect(goalStatus(60, 60)).toEqual({ kind: 'set', goal: 60, minutes: 60, met: true, progress: 1 })
  })

  it('gives the ring progress and caps it at 1', () => {
    expect(goalStatus(30, 120)).toMatchObject({ progress: 0.25, met: false })
    expect(goalStatus(300, 120)).toMatchObject({ progress: 1, met: true })
  })

  it('starts at 0', () => {
    expect(goalStatus(0, 1440)).toEqual({ kind: 'set', goal: 1440, minutes: 0, met: false, progress: 0 })
  })
})
