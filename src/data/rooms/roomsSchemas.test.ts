import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { USER_ERROR_CODES } from '@/data/apiErrors'
import {
  chatMessageRowSchema,
  createRoomSchema,
  inviteRoomSchema,
  leaveResultSchema,
  memberLimitSchema,
  messageBodySchema,
  myMembershipRowSchema,
  roomNameSchema,
  roomStatsSchema,
} from './roomsSchemas'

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

describe('roomStatsSchema (get_room_stats, task 057)', () => {
  it('member, former and shared rows', () => {
    expect(
      roomStatsSchema.parse([
        { day: '2026-12-01', kind: 'member', user_id: USER, study_seconds: 135, minutes: 2 },
        { day: '2026-12-01', kind: 'former', user_id: null, study_seconds: 60, minutes: 1 },
        { day: '2026-12-01', kind: 'shared', user_id: null, study_seconds: 0, minutes: 0 },
      ]),
    ).toEqual([
      { day: '2026-12-01', kind: 'member', userId: USER, studySeconds: 135, minutes: 2 },
      { day: '2026-12-01', kind: 'former', userId: null, studySeconds: 60, minutes: 1 },
      { day: '2026-12-01', kind: 'shared', userId: null, studySeconds: 0, minutes: 0 },
    ])
  })

  it('refuses an unknown kind, a bad day or a negative value', () => {
    const ok = { day: '2026-12-01', kind: 'member', user_id: USER, study_seconds: 1, minutes: 0 }
    expect(roomStatsSchema.safeParse([{ ...ok, kind: 'other' }]).success).toBe(false)
    expect(roomStatsSchema.safeParse([{ ...ok, day: '2026-13-01' }]).success).toBe(false)
    expect(roomStatsSchema.safeParse([{ ...ok, minutes: -1 }]).success).toBe(false)
  })
})

describe('messageBodySchema (X2, task 057)', () => {
  it('trims spaces like the database and accepts 1–500 characters', () => {
    expect(messageBodySchema.parse('  hello ')).toBe('hello')
    expect(messageBodySchema.parse(`line 1\nline 2`)).toBe('line 1\nline 2')
    expect(messageBodySchema.safeParse('a'.repeat(500)).success).toBe(true)
  })

  it('refuses empty, whitespace only and over 500', () => {
    for (const body of ['', '    ', '\n', 'a'.repeat(501)]) {
      expect(messageBodySchema.safeParse(body).error?.issues.map((i) => i.message)).toEqual(['invalid_message'])
    }
  })
})

describe('room settings fields (task 058)', () => {
  it('the name: trimmed, 1–50 characters, like rename_room', () => {
    expect(roomNameSchema.parse('  Owls  ')).toBe('Owls')
    expect(roomNameSchema.safeParse('ö'.repeat(50)).success).toBe(true)
    for (const name of ['', '   ', 'x'.repeat(51)]) {
      expect(roomNameSchema.safeParse(name).error?.issues.map((i) => i.message)).toEqual(['invalid_room_name'])
    }
  })

  it('the limit: 1–20, whole, and not below the member count', () => {
    const schema = memberLimitSchema(5)
    expect(schema.parse(5)).toBe(5)
    expect(schema.parse(20)).toBe(20)
    expect(schema.safeParse(4).error?.issues.map((i) => i.message)).toEqual(['member_limit_below_count'])
    for (const limit of [0, 21, 5.5, Number.NaN]) {
      expect(schema.safeParse(limit).error?.issues[0]?.message).toBe('invalid_member_limit')
    }
  })

  it("leave_room's answers", () => {
    expect(leaveResultSchema.options).toEqual(['left', 'room_deleted'])
  })
})

describe('chatMessageRowSchema', () => {
  it('keeps the raw timestamp for the cursor and the epoch ms for display', () => {
    const row = { id: ROOM, user_id: USER, body: 'hi', created_at: '2026-12-05T10:00:00.123456+00:00' }
    expect(chatMessageRowSchema.parse(row)).toEqual({
      id: ROOM,
      userId: USER,
      body: 'hi',
      createdAt: Date.parse('2026-12-05T10:00:00.123Z'),
      cursor: '2026-12-05T10:00:00.123456+00:00',
    })
    expect(chatMessageRowSchema.safeParse({ ...row, created_at: 'nope' }).success).toBe(false)
  })
})
