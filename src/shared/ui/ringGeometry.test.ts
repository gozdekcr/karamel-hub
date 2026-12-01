import { describe, expect, it } from 'vitest'
import { clampProgress, RING_CIRCUMFERENCE, ringDashArray } from './ringGeometry'

describe('clampProgress', () => {
  it.each([
    [0.75, 0.75],
    [0, 0],
    [1, 1],
    [1.4, 1], // more than the goal still draws a full ring
    [-0.2, 0],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
  ])('%s → %s', (input, expected) => {
    expect(clampProgress(input)).toBe(expected)
  })
})

describe('ringDashArray', () => {
  const full = RING_CIRCUMFERENCE.toFixed(1)

  it('draws nothing at 0 and the whole ring at 1', () => {
    expect(ringDashArray(0)).toBe(`0.0 ${full}`)
    expect(ringDashArray(1)).toBe(`${full} ${full}`)
  })

  it('draws three quarters at 0.75', () => {
    expect(ringDashArray(0.75)).toBe(`${(RING_CIRCUMFERENCE * 0.75).toFixed(1)} ${full}`)
  })

  it('never draws more than the ring', () => {
    expect(ringDashArray(2)).toBe(ringDashArray(1))
  })
})
