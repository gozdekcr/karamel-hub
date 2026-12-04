import { describe, expect, it } from 'vitest'
import { memberLines, roomNameLength, sortByName, trimRoomName } from './roomList'

const compare = new Intl.Collator('tr', { sensitivity: 'base' }).compare

describe('room names as the database stores them', () => {
  it('trims spaces only, like btrim', () => {
    expect(trimRoomName('  Gece  ')).toBe('Gece')
    expect(trimRoomName('\tGece\n')).toBe('\tGece\n')
  })

  it('counts code points, like char_length', () => {
    expect(roomNameLength('  ab  ')).toBe(2)
    expect(roomNameLength('🐱🐱')).toBe(2)
    expect(roomNameLength('   ')).toBe(0)
  })
})

describe('sortByName', () => {
  it('orders by name in the UI language, then by id', () => {
    const rooms = [
      { id: '3', name: 'zeytin' },
      { id: '2', name: 'Çay' },
      { id: '1', name: 'çay' },
      { id: '4', name: 'Cam' },
    ]
    expect(sortByName(rooms, compare).map((r) => r.id)).toEqual(['4', '1', '2', '3'])
  })

  it('does not change its input', () => {
    const rooms = [
      { id: '2', name: 'b' },
      { id: '1', name: 'a' },
    ]
    sortByName(rooms, compare)
    expect(rooms[0]!.id).toBe('2')
  })
})

describe('memberLines', () => {
  const people = ['Eda', 'Ali', 'Can', 'Deniz', 'Bora', 'Fikret'].map((name, i) => ({ id: String(i), name }))

  it('shows the first four by name and counts the rest', () => {
    const { shown, more } = memberLines(people, compare)
    expect(shown.map((p) => p.name)).toEqual(['Ali', 'Bora', 'Can', 'Deniz'])
    expect(more).toBe(2)
  })

  it('shows everyone when four or fewer', () => {
    expect(memberLines(people.slice(0, 4), compare).more).toBe(0)
    expect(memberLines(people.slice(0, 4), compare).shown).toHaveLength(4)
    expect(memberLines([], compare)).toEqual({ shown: [], more: 0 })
  })
})
