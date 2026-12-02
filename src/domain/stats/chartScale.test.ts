import { describe, expect, it } from 'vitest'
import { barHeight, chartScale } from './chartScale'

describe('chartScale', () => {
  it('draws an empty chart with one quarter-hour step', () => {
    expect(chartScale([0, 0, 0], null)).toEqual({ max: 15, ticks: [0, 15] })
    expect(chartScale([], null)).toEqual({ max: 15, ticks: [0, 15] })
  })

  it('uses quarter or half hours for small values', () => {
    expect(chartScale([45], null)).toEqual({ max: 45, ticks: [0, 15, 30, 45] })
    expect(chartScale([61], null)).toEqual({ max: 90, ticks: [0, 30, 60, 90] })
  })

  it('uses whole hours above two hours, at most four steps', () => {
    expect(chartScale([125], null)).toEqual({ max: 180, ticks: [0, 60, 120, 180] })
    expect(chartScale([240], null)).toEqual({ max: 240, ticks: [0, 60, 120, 180, 240] })
    expect(chartScale([241], null)).toEqual({ max: 360, ticks: [0, 120, 240, 360] })
  })

  it('keeps the goal line inside the chart', () => {
    expect(chartScale([30], 120)).toEqual({ max: 120, ticks: [0, 30, 60, 90, 120] })
    expect(chartScale([10], 1440).max).toBeGreaterThanOrEqual(1440)
  })

  it('handles a full day', () => {
    const scale = chartScale([1500], null)
    expect(scale.max).toBeGreaterThanOrEqual(1500)
    expect(scale.ticks.length).toBeLessThanOrEqual(5)
  })
})

describe('barHeight', () => {
  const scale = { max: 120, ticks: [0, 60, 120] }
  it('maps minutes onto the plot height', () => {
    expect(barHeight(0, scale, 200)).toBe(0)
    expect(barHeight(60, scale, 200)).toBe(100)
    expect(barHeight(120, scale, 200)).toBe(200)
  })
  it('never leaves the plot', () => {
    expect(barHeight(-5, scale, 200)).toBe(0)
    expect(barHeight(500, scale, 200)).toBe(200)
  })
})
