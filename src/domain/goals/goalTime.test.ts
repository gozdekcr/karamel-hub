import { describe, expect, it } from 'vitest'
import { fromMinutes, toMinutes } from './goalTime'

describe('toMinutes', () => {
  it('turns hours and minutes into minutes', () => {
    expect(toMinutes({ hours: 0, minutes: 1 })).toBe(1)
    expect(toMinutes({ hours: 1, minutes: 30 })).toBe(90)
    expect(toMinutes({ hours: 24, minutes: 0 })).toBe(1440)
    expect(toMinutes({ hours: 168, minutes: 0 })).toBe(10080)
  })
})

describe('fromMinutes', () => {
  it('splits minutes into hours and 0–59 minutes', () => {
    expect(fromMinutes(1)).toEqual({ hours: 0, minutes: 1 })
    expect(fromMinutes(59)).toEqual({ hours: 0, minutes: 59 })
    expect(fromMinutes(60)).toEqual({ hours: 1, minutes: 0 })
    expect(fromMinutes(90)).toEqual({ hours: 1, minutes: 30 })
    expect(fromMinutes(1440)).toEqual({ hours: 24, minutes: 0 })
    expect(fromMinutes(10080)).toEqual({ hours: 168, minutes: 0 })
  })

  it('is the inverse of toMinutes', () => {
    for (const total of [1, 59, 61, 599, 1439, 1440, 10079, 10080]) {
      expect(toMinutes(fromMinutes(total))).toBe(total)
    }
  })
})
