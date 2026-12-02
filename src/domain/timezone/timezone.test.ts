import { describe, expect, it } from 'vitest'
import { timezoneOptions } from './timezone'

describe('timezoneOptions', () => {
  it('sorts the names and keeps each once', () => {
    expect(timezoneOptions(['Europe/Istanbul', 'Asia/Tokyo', 'Europe/Berlin'], 'Asia/Tokyo')).toEqual([
      'Asia/Tokyo',
      'Europe/Berlin',
      'Europe/Istanbul',
    ])
  })

  it('adds the saved value when the browser does not list it', () => {
    expect(timezoneOptions(['Europe/Istanbul'], 'UTC')).toEqual(['Europe/Istanbul', 'UTC'])
    expect(timezoneOptions([], 'UTC')).toEqual(['UTC'])
  })
})
