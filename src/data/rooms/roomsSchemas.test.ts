import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { USER_ERROR_CODES } from '@/data/apiErrors'
import { createRoomSchema, inviteRoomSchema, myMembershipRowSchema } from './roomsSchemas'

const ROOM = '0b6f8a4e-6c2b-4d8e-9a51-2f3c4d5e6f70'
const USER = '7a1c2e3f-4b5d-4e6f-8a9b-0c1d2e3f4a5b'

describe('createRoomSchema', () => {
  it('trims spaces and accepts 1–50 characters and a limit of 1–20', () => {
    expect(createRoomSchema.parse({ name: '  Gece kuşları ', memberLimit: 10 })).toEqual({
      name: 'Gece kuşları',
      memberLimit: 10,
    })
    expect(createRoomSchema.safeParse({ name: 'a'.repeat(50), memberLimit: 1 }).success).toBe(true)
    expect(createRoomSchema.safeParse({ name: 'a', memberLimit: 20 }).success).toBe(true)
  })

  it('refuses an empty or too long name with the API code', () => {
    for (const name of ['', '   ', 'a'.repeat(51)]) {
      const result = createRoomSchema.safeParse({ name, memberLimit: 10 })
      expect(result.error?.issues.map((i) => i.message)).toEqual(['invalid_room_name'])
    }
  })

  it('refuses a limit outside 1–20, a fraction and no number with the API code', () => {
    for (const memberLimit of [0, 21, 2.5, Number.NaN]) {
      const result = createRoomSchema.safeParse({ name: 'Oda', memberLimit })
      expect(result.success).toBe(false)
      expect(new Set(result.error?.issues.map((i) => i.message))).toEqual(new Set(['invalid_member_limit']))
    }
  })
})

describe('row schemas', () => {
  it('reads an own membership with its room', () => {
    expect(
      myMembershipRowSchema.parse({
        id: USER,
        room_id: ROOM,
        role: 'owner',
        rooms: { name: 'Oda', member_limit: 10, creator_id: USER },
      }),
    ).toEqual({ membershipId: USER, roomId: ROOM, role: 'owner', name: 'Oda', memberLimit: 10, creatorId: USER })
  })

  it('reads the invite preview, with and without the room id', () => {
    expect(inviteRoomSchema.parse([{ name: 'Oda', room_id: null }])).toEqual({ name: 'Oda', roomId: null })
    expect(inviteRoomSchema.parse([{ name: 'Oda', room_id: ROOM }])).toEqual({ name: 'Oda', roomId: ROOM })
    expect(inviteRoomSchema.safeParse([]).success).toBe(false)
  })
})

describe('error texts', () => {
  it('the create and invite codes are codes a user can act on (report 047 §4)', () => {
    for (const code of ['invalid_room_name', 'invalid_member_limit', 'room_limit_reached', 'invite_invalid', 'room_full']) {
      expect(USER_ERROR_CODES).toContain(code)
    }
  })

  it('every code a user can act on has a text in EN and TR', () => {
    for (const lang of ['en', 'tr']) {
      const common = JSON.parse(readFileSync(new URL(`../../locales/${lang}/common.json`, import.meta.url), 'utf8')) as {
        apiErrors: Record<string, string>
      }
      for (const code of USER_ERROR_CODES) expect(common.apiErrors[code], `${lang}: ${code}`).toBeTruthy()
    }
  })
})
