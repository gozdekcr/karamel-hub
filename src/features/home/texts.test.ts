import { createInstance, type TFunction } from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import enCommon from '@/locales/en/common.json'
import en from '@/locales/en/home.json'
import trCommon from '@/locales/tr/common.json'
import tr from '@/locales/tr/home.json'
import { formatDuration } from '@/shared/format/duration'
import { streakBadgeText } from './texts'

// Home texts with the real locale files and i18next's plural rules (task 038-v2).

const i18n = createInstance()
let tTr: TFunction<'home'>
let tEn: TFunction<'home'>
let cTr: TFunction<'common'>
let cEn: TFunction<'common'>

beforeAll(async () => {
  await i18n.init({
    resources: { tr: { home: tr, common: trCommon }, en: { home: en, common: enCommon } },
    lng: 'en',
    ns: ['home', 'common'],
    defaultNS: 'home',
    interpolation: { escapeValue: false },
  })
  tTr = i18n.getFixedT('tr', 'home') as TFunction<'home'>
  tEn = i18n.getFixedT('en', 'home') as TFunction<'home'>
  cTr = i18n.getFixedT('tr', 'common') as TFunction<'common'>
  cEn = i18n.getFixedT('en', 'common') as TFunction<'common'>
})

describe('streak badge', () => {
  it('a running streak with the longest', () => {
    expect(streakBadgeText(tTr, { current: 14, longest: 20 })).toEqual({
      main: '14 günlük seri',
      longest: 'en uzun 20 gün',
    })
    expect(streakBadgeText(tEn, { current: 1, longest: 1 })).toEqual({
      main: '1-day streak',
      longest: 'longest 1 day',
    })
  })

  it('at 0 it encourages instead (never "0-day streak"); the longest only when above 0', () => {
    expect(streakBadgeText(tTr, { current: 0, longest: 0 })).toEqual({
      main: 'Bugün 25 dk çalış, seriyi başlat',
      longest: null,
    })
    expect(streakBadgeText(tEn, { current: 0, longest: 5 })).toEqual({
      main: 'Study 25 min today to start a streak',
      longest: 'longest 5 days',
    })
  })
})

describe('goal and streak rows, tasks, calendar', () => {
  it('goal rows as "done / goal"', () => {
    const tr = tTr('goals.ofGoal', { done: formatDuration(cTr, 45), goal: formatDuration(cTr, 90) })
    expect(tr).toBe('45 dk / 1 sa 30 dk')
    const en = tEn('goals.ofGoal', { done: formatDuration(cEn, 240), goal: formatDuration(cEn, 600) })
    expect(en).toBe('4 h / 10 h')
  })

  it('streak row', () => {
    expect(tTr('goals.streakToday', { minutes: 12, target: 25 })).toBe('bugün 12/25 dk')
    expect(tEn('goals.streakDays', { count: 1 })).toBe('1 day')
    expect(tEn('goals.streakCounted')).toBe('today counts ✓')
  })

  it('"+N more tasks" in both languages', () => {
    expect(tTr('tasks.more', { count: 3 })).toBe('+3 görev daha')
    expect(tEn('tasks.more', { count: 1 })).toBe('+1 more task')
    expect(tEn('tasks.more', { count: 2 })).toBe('+2 more tasks')
  })

  it('calendar day labels', () => {
    const date = 'Wednesday, December 3'
    expect(tEn('calendar.day', { date, time: formatDuration(cEn, 80) })).toBe('Wednesday, December 3: 1 h 20 min')
    expect(tTr('calendar.dayNone', { date: '3 Aralık Perşembe' })).toBe('3 Aralık Perşembe: çalışma yok')
  })
})
