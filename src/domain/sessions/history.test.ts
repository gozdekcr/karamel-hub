import { describe, expect, it } from 'vitest'
import {
  browserZoneDiffers,
  checkTimes,
  cutPage,
  endDayOffset,
  isLocalDateTime,
  localClock,
  localDay,
  PAGE_SIZE,
  toLocalDateTime,
} from './history'

describe('local times', () => {
  it('accepts the datetime-local format only, with a real calendar date', () => {
    expect(isLocalDateTime('2026-11-10T23:30')).toBe(true)
    expect(isLocalDateTime('2026-11-10T24:00')).toBe(false)
    expect(isLocalDateTime('2026-02-30T10:00')).toBe(false)
    expect(isLocalDateTime('2026-11-10 23:30')).toBe(false)
    expect(isLocalDateTime('')).toBe(false)
  })

  it('reads the database format, dropping seconds', () => {
    expect(toLocalDateTime('2026-11-10T23:30:00')).toBe('2026-11-10T23:30')
    expect(toLocalDateTime('2026-11-10T23:30:59.123456')).toBe('2026-11-10T23:30')
    expect(toLocalDateTime('2026-11-10 23:30')).toBe('2026-11-10T23:30')
    expect(toLocalDateTime('2026-13-10T23:30:00')).toBeNull()
    expect(toLocalDateTime('yesterday')).toBeNull()
  })

  it('cuts day and clock', () => {
    expect(localDay('2026-11-10T23:30')).toBe('2026-11-10')
    expect(localClock('2026-11-10T23:30')).toBe('23:30')
  })

  it('counts the days from the start to the end', () => {
    expect(endDayOffset('2026-11-10T23:30', '2026-11-10T23:59')).toBe(0)
    expect(endDayOffset('2026-11-10T23:30', '2026-11-11T00:40')).toBe(1)
    expect(endDayOffset('2026-11-30T23:30', '2026-12-02T00:10')).toBe(2)
  })
})

describe('checkTimes', () => {
  it('needs both times', () => {
    expect(checkTimes('', '2026-11-10T10:00')).toBe('startRequired')
    expect(checkTimes('2026-11-10T10:00', '')).toBe('endRequired')
  })

  it('accepts an end after the start, also on the next day', () => {
    expect(checkTimes('2026-11-10T10:00', '2026-11-10T10:01')).toBeNull()
    expect(checkTimes('2026-11-10T23:30', '2026-11-11T00:40')).toBeNull()
  })

  it('refuses an equal end and an end clearly before the start', () => {
    expect(checkTimes('2026-11-10T10:00', '2026-11-10T10:00')).toBe('endNotAfterStart')
    expect(checkTimes('2026-11-10T10:00', '2026-11-10T09:00')).toBe('endNotAfterStart')
    expect(checkTimes('2026-11-11T00:10', '2026-11-10T23:50')).toBe('endNotAfterStart')
  })

  it('leaves a possible fold (same day, less than an hour earlier) to the database', () => {
    expect(checkTimes('2026-10-25T02:50', '2026-10-25T02:20')).toBeNull()
    expect(checkTimes('2026-10-25T02:50', '2026-10-25T01:51')).toBeNull()
    expect(checkTimes('2026-10-25T02:50', '2026-10-25T01:50')).toBe('endNotAfterStart')
  })
})

describe('cutPage', () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ startedAt: `t${i}` }))

  it('shows a whole page and gives the next key when one more row came back', () => {
    const page = cutPage(rows(PAGE_SIZE + 1))
    expect(page.rows).toHaveLength(PAGE_SIZE)
    expect(page.nextBefore).toBe(`t${PAGE_SIZE - 1}`)
  })

  it('has no next page otherwise', () => {
    expect(cutPage(rows(PAGE_SIZE)).nextBefore).toBeNull()
    expect(cutPage(rows(3))).toEqual({ rows: rows(3), nextBefore: null })
    expect(cutPage([])).toEqual({ rows: [], nextBefore: null })
  })
})

describe('browserZoneDiffers', () => {
  it('warns only when the browser names another zone', () => {
    expect(browserZoneDiffers('Europe/Istanbul', 'Europe/Berlin')).toBe(true)
    expect(browserZoneDiffers('Europe/Istanbul', 'Europe/Istanbul')).toBe(false)
    expect(browserZoneDiffers('Europe/Istanbul', undefined)).toBe(false)
    expect(browserZoneDiffers('Europe/Istanbul', '')).toBe(false)
  })
})
