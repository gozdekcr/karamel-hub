import { describe, expect, it } from 'vitest'
import type { MemberStatus } from './memberStatus'
import {
  HOME_LINES_MAX,
  HOME_ROOMS_MAX,
  homeLines,
  homeRooms,
  roomActivity,
  roomCardLines,
  statusKnown,
} from './homeRooms'
import { MEMBER_LINES_MAX } from './roomList'

const compare = (a: string, b: string) => a.localeCompare(b, 'en')
const VIEWER = 'me'

const m = (userId: string, status: MemberStatus, displayName = userId) => ({ userId, displayName, status })
const room = (id: string, name: string, members: ReturnType<typeof m>[]) => ({ id, name, members })

describe('statusKnown', () => {
  it('before Presence has synced: only running sessions and the viewer', () => {
    expect(statusKnown('studying', false, false)).toBe(true)
    expect(statusKnown('paused', false, false)).toBe(true)
    expect(statusKnown('online', true, false)).toBe(true)
    expect(statusKnown('online', false, false)).toBe(false)
    expect(statusKnown('offline', false, false)).toBe(false)
  })

  it('once synced: every status', () => {
    expect(statusKnown('offline', false, true)).toBe(true)
    expect(statusKnown('online', false, true)).toBe(true)
  })
})

describe('roomActivity', () => {
  it('ranks a room by what the others do, never by the viewer', () => {
    expect(roomActivity([m(VIEWER, 'studying'), m('b', 'offline')], VIEWER)).toBe(2)
    expect(roomActivity([m(VIEWER, 'online'), m('b', 'online')], VIEWER)).toBe(1)
    expect(roomActivity([m(VIEWER, 'online'), m('b', 'online'), m('c', 'studying')], VIEWER)).toBe(0)
  })

  it('counts a paused session as studying', () => {
    expect(roomActivity([m('b', 'paused')], VIEWER)).toBe(0)
  })
})

describe('homeRooms', () => {
  it('orders studying, then online, then the rest; by name inside each group', () => {
    const rooms = [
      room('1', 'Alpha', [m(VIEWER, 'online'), m('b', 'offline')]),
      room('2', 'Zeta', [m(VIEWER, 'online'), m('b', 'studying')]),
      room('3', 'Beta', [m(VIEWER, 'online'), m('b', 'online')]),
      room('4', 'Delta', [m(VIEWER, 'studying'), m('b', 'paused')]),
    ]
    const { shown, more } = homeRooms(rooms, VIEWER, compare)
    expect(shown.map((r) => r.name)).toEqual(['Delta', 'Zeta', 'Beta'])
    expect(more).toBe(1)
  })

  it('shows at most HOME_ROOMS_MAX rooms', () => {
    const rooms = ['A', 'B', 'C', 'D', 'E'].map((name) => room(name, name, [m(VIEWER, 'online')]))
    const { shown, more } = homeRooms(rooms, VIEWER, compare)
    expect(shown).toHaveLength(HOME_ROOMS_MAX)
    expect(shown.map((r) => r.name)).toEqual(['A', 'B', 'C'])
    expect(more).toBe(2)
  })

  it('shows every room and no "more" when there are few', () => {
    const { shown, more } = homeRooms([room('1', 'A', [m(VIEWER, 'online')])], VIEWER, compare)
    expect(shown).toHaveLength(1)
    expect(more).toBe(0)
  })
})

describe('homeLines', () => {
  it('lists others who study or are online, studying first, never the viewer or offline ones', () => {
    const members = [
      m(VIEWER, 'studying'),
      m('olga', 'online', 'Olga'),
      m('ali', 'offline', 'Ali'),
      m('zed', 'studying', 'Zed'),
      m('pia', 'paused', 'Pia'),
    ]
    const { shown, more } = homeLines(members, VIEWER, compare)
    expect(shown.map((x) => x.displayName)).toEqual(['Pia', 'Zed', 'Olga'])
    expect(more).toBe(0)
  })

  it('shows at most HOME_LINES_MAX lines and counts the rest', () => {
    const members = ['a', 'b', 'c', 'd', 'e'].map((id) => m(id, 'online'))
    const { shown, more } = homeLines(members, VIEWER, compare)
    expect(shown).toHaveLength(HOME_LINES_MAX)
    expect(more).toBe(2)
  })

  it('is empty when nobody else is active', () => {
    expect(homeLines([m(VIEWER, 'online'), m('b', 'offline')], VIEWER, compare)).toEqual({ shown: [], more: 0 })
  })
})

describe('roomCardLines', () => {
  it('keeps every member, the viewer and offline ones included, in status order', () => {
    const members = [m('ali', 'offline', 'Ali'), m(VIEWER, 'online', 'Me'), m('zed', 'studying', 'Zed')]
    expect(roomCardLines(members, compare).shown.map((x) => x.displayName)).toEqual(['Zed', 'Me', 'Ali'])
  })

  it('shows MEMBER_LINES_MAX lines and counts the rest', () => {
    const members = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => m(id, 'offline'))
    const { shown, more } = roomCardLines(members, compare)
    expect(shown).toHaveLength(MEMBER_LINES_MAX)
    expect(more).toBe(2)
  })
})
