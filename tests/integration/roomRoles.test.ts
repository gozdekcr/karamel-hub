import { beforeAll, describe, expect, it } from 'vitest'
import { createUsers, type TestUser } from '../localStack.ts'
import { errorCodes, inviteToken, must, openMemberIds, outcome, rpc } from './rpc.ts'

// P3-03 races (task 052): role calls fired at once through the API against the local stack.
// Every role function takes the room lock first, so the outcomes must be one of the serial
// orders. Each scenario runs ten rounds; the mutation check of task 052 removed the room lock
// and widened the window with pg_sleep to show that the tests fail without it.

let a: TestUser // creator-role holder
let o1: TestUser
let o2: TestUser
let b: TestUser
let c: TestUser
let d: TestUser

beforeAll(async () => {
  ;[a, o1, o2, b, c, d] = await createUsers(6, 'rr')
}, 60_000)

/** A room created by A with the given members joined and owners promoted. */
async function room(limit: number, members: TestUser[], owners: TestUser[]): Promise<string> {
  const roomId = await must<string>(rpc(a, 'create_room', { p_name: 'Roles race', p_member_limit: limit }))
  const token = await inviteToken(a, roomId)
  for (const m of members) await must(rpc(m, 'join_room', { p_token: token }))
  for (const o of owners) await must(rpc(a, 'set_owner_role', { p_room_id: roomId, p_user_id: o.id, p_is_owner: true }))
  return roomId
}

/** The creator rule from outside: the holder is an open owner of the room. */
async function creatorIsOpenOwner(viewer: TestUser, roomId: string): Promise<string> {
  const { data: r, error } = await viewer.client.from('rooms').select('creator_id').eq('id', roomId).single()
  if (error) throw error
  const creatorId = (r as { creator_id: string }).creator_id
  const { data: m, error: e2 } = await viewer.client
    .from('room_memberships')
    .select('role')
    .eq('room_id', roomId)
    .eq('user_id', creatorId)
    .is('left_at', null)
  if (e2) throw e2
  expect(m).toEqual([{ role: 'owner' }])
  return creatorId
}

describe('room role races (P3-03)', () => {
  it('I5: two owners remove each other at once: exactly one goes, ten rounds', async () => {
    for (let round = 0; round < 10; round += 1) {
      const roomId = await room(5, [o1, o2], [o1, o2])
      const results = await Promise.all([
        rpc(o1, 'remove_member', { p_room_id: roomId, p_user_id: o2.id }),
        rpc(o2, 'remove_member', { p_room_id: roomId, p_user_id: o1.id }),
      ])
      expect(errorCodes(results)).toEqual(['not_room_member'])
      const remaining = await openMemberIds(a, roomId)
      expect(remaining).toHaveLength(2)
      expect(remaining).toContain(a.id)
      expect(await creatorIsOpenOwner(a, roomId)).toBe(a.id)
      await must(rpc(a, 'delete_room', { p_room_id: roomId }))
    }
  })

  it('I6: hand-over to B while an owner removes B: never a removed holder, ten rounds', async () => {
    for (let round = 0; round < 10; round += 1) {
      const roomId = await room(5, [o1, b], [o1])
      const [transfer, removal] = await Promise.all([
        rpc(a, 'transfer_creator_role', { p_room_id: roomId, p_user_id: b.id }),
        rpc(o1, 'remove_member', { p_room_id: roomId, p_user_id: b.id }),
      ])
      // Either the hand-over went first (B is protected) or the removal did (B is gone).
      const pair = [outcome(transfer), outcome(removal)]
      expect([
        [null, 'creator_protected'],
        ['member_not_found', null],
      ]).toContainEqual(pair)
      const holder = await creatorIsOpenOwner(a, roomId)
      expect(holder).toBe(pair[0] === null ? b.id : a.id)
      const holderUser = holder === b.id ? b : a
      await must(rpc(holderUser, 'delete_room', { p_room_id: roomId }))
    }
  })

  it('I7: lowering the limit while two people join: never more members than the limit, ten rounds', async () => {
    for (let round = 0; round < 10; round += 1) {
      const roomId = await room(5, [o1, b], [o1])
      const token = await inviteToken(a, roomId)
      const results = await Promise.all([
        rpc(o1, 'set_member_limit', { p_room_id: roomId, p_member_limit: 3 }),
        rpc(c, 'join_room', { p_token: token }),
        rpc(d, 'join_room', { p_token: token }),
      ])
      const [limit, ...joins] = results
      const { data: r, error } = await a.client.from('rooms').select('member_limit').eq('id', roomId).single()
      if (error) throw error
      const stored = (r as { member_limit: number }).member_limit
      const count = (await openMemberIds(a, roomId)).length
      expect(count).toBeLessThanOrEqual(stored)
      // The limit went through (3, both joins full) or came after a join (refused, limit 5).
      expect([
        [3, 'room_full', 'room_full'],
        ['member_limit_below_count', ...joins.map(outcome)],
      ]).toContainEqual([outcome(limit), ...joins.map(outcome)])
      expect(stored).toBe(limit.error ? 5 : 3)
      expect(count).toBe(limit.error ? 3 + joins.filter((j) => !j.error).length : 3)
      await must(rpc(a, 'delete_room', { p_room_id: roomId }))
    }
  })

  it('I8: removal while the removed member uses the old link: afterwards it never works, ten rounds', async () => {
    for (let round = 0; round < 10; round += 1) {
      const roomId = await room(5, [o1, b], [o1])
      const oldToken = await inviteToken(a, roomId)
      const [removal, join] = await Promise.all([
        rpc(o1, 'remove_member', { p_room_id: roomId, p_user_id: b.id }),
        rpc(b, 'join_room', { p_token: oldToken }),
      ])
      expect(removal.error).toBeNull()
      // The join came first (B was still a member: the room id, no change) or after the
      // removal (the link was regenerated: invite_invalid).
      expect([roomId, 'invite_invalid']).toContain(outcome(join))
      expect(await openMemberIds(a, roomId)).not.toContain(b.id)
      const late = await rpc(b, 'join_room', { p_token: oldToken })
      expect(late.error?.message).toBe('invite_invalid')
      await must(rpc(a, 'delete_room', { p_room_id: roomId }))
    }
  })
})
