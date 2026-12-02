import { describe, expect, it } from 'vitest'
import { calendarTone } from './calendarTone'

describe('calendarTone', () => {
  it.each([
    [0, 'none'],
    [1, 'tone1'],
    [29, 'tone1'],
    [30, 'tone2'],
    [59, 'tone2'],
    [60, 'tone3'],
    [119, 'tone3'],
    [120, 'tone4'],
    [1500, 'tone4'],
  ] as const)('%i minutes → %s (UI_UX.md §6.2)', (minutes, tone) => {
    expect(calendarTone(minutes)).toBe(tone)
  })
})
