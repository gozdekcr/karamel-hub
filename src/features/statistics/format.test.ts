import { createInstance, type TFunction } from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import enCommon from '@/locales/en/common.json'
import en from '@/locales/en/statistics.json'
import trCommon from '@/locales/tr/common.json'
import tr from '@/locales/tr/statistics.json'
import { formatDuration } from '@/shared/format/duration'
import { formatAxisTick } from './format'

// The Statistics texts with the real locale files and i18next's plural rules (task 037-v5).
// Durations come from the common namespace (task 038-v2).

const i18n = createInstance()
let tTr: TFunction<'statistics'>
let tEn: TFunction<'statistics'>
let cTr: TFunction<'common'>
let cEn: TFunction<'common'>

beforeAll(async () => {
  await i18n.init({
    resources: {
      tr: { statistics: tr, common: trCommon },
      en: { statistics: en, common: enCommon },
    },
    lng: 'en',
    ns: ['statistics', 'common'],
    defaultNS: 'statistics',
    interpolation: { escapeValue: false },
  })
  tTr = i18n.getFixedT('tr', 'statistics') as TFunction<'statistics'>
  tEn = i18n.getFixedT('en', 'statistics') as TFunction<'statistics'>
  cTr = i18n.getFixedT('tr', 'common') as TFunction<'common'>
  cEn = i18n.getFixedT('en', 'common') as TFunction<'common'>
})

describe('durations and the y axis', () => {
  it('writes hours and minutes in both languages', () => {
    expect(formatDuration(cTr, 276)).toBe('4 sa 36 dk')
    expect(formatDuration(cEn, 276)).toBe('4 h 36 min')
    expect(formatDuration(cTr, 120)).toBe('2 sa')
    expect(formatDuration(cEn, 45)).toBe('45 min')
  })

  it('labels the bottom of the axis with a plain 0', () => {
    expect(formatAxisTick(cTr, 0)).toBe('0')
    expect(formatAxisTick(cEn, 0)).toBe('0')
    expect(formatAxisTick(cTr, 30)).toBe('30 dk')
    expect(formatAxisTick(cEn, 90)).toBe('1 h 30 min')
  })
})

describe('goal counters', () => {
  it('Turkish: "1/3 günde tuttu", "1/4 haftada tuttu" (one and many)', () => {
    expect(tTr('tiles.daysMet', { met: 1, counted: 3, count: 3 })).toBe('1/3 günde tuttu')
    expect(tTr('tiles.daysMet', { met: 1, counted: 1, count: 1 })).toBe('1/1 günde tuttu')
    expect(tTr('tiles.weeksMet', { met: 1, counted: 4, count: 4 })).toBe('1/4 haftada tuttu')
  })

  it('English stays as it was', () => {
    expect(tEn('tiles.daysMet', { met: 1, counted: 3, count: 3 })).toBe('met on 1 of 3 days')
    expect(tEn('tiles.daysMet', { met: 1, counted: 1, count: 1 })).toBe('met on 1 of 1 day')
    expect(tEn('tiles.weeksMet', { met: 1, counted: 4, count: 4 })).toBe('met in 1 of 4 weeks')
  })
})

describe('the weekly tile second line', () => {
  it('time left, met, not met', () => {
    expect(tTr('tiles.weekLeft', { time: formatDuration(cTr, 276) })).toBe('4 sa 36 dk kaldı')
    expect(tEn('tiles.weekLeft', { time: formatDuration(cEn, 276) })).toBe('4 h 36 min left')
    expect(tTr('tiles.weekMet')).toBe('✓ tuttu')
    expect(tEn('tiles.weekMet')).toBe('✓ met')
    expect(tTr('tiles.weekMissed')).toBe('tutmadı')
    expect(tEn('tiles.weekMissed')).toBe('not met')
  })
})
