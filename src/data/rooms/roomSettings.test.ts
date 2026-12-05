import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/data/apiErrors'

// The settings calls send exactly their parameters and turn database errors into codes
// (task 058). The functions themselves are tested with pgTAP.

type RpcAnswer = { data: unknown; error: { code: string; message: string } | null }
const rpc = vi.hoisted(() => vi.fn<(fn: string, params: Record<string, unknown>) => Promise<RpcAnswer>>())
vi.mock('@/data/supabase', () => ({ supabase: { rpc } }))

const settings = await import('./roomSettings')

const ROOM = '22222222-2222-4222-8222-222222222222'
const ELIF = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  rpc.mockReset()
  rpc.mockResolvedValue({ data: null, error: null })
})

describe('parameters', () => {
  it.each([
    ['renameRoom', () => settings.renameRoom(ROOM, 'Owls'), 'rename_room', { p_room_id: ROOM, p_name: 'Owls' }, 'Owls'],
    ['setMemberLimit', () => settings.setMemberLimit(ROOM, 6), 'set_member_limit', { p_room_id: ROOM, p_member_limit: 6 }, 6],
    ['regenerateInviteLink', () => settings.regenerateInviteLink(ROOM), 'regenerate_invite_link', { p_room_id: ROOM }, 'token'],
    ['setOwnerRole', () => settings.setOwnerRole(ROOM, ELIF, true), 'set_owner_role', { p_room_id: ROOM, p_user_id: ELIF, p_is_owner: true }, 'owner'],
    ['stepDown', () => settings.stepDown(ROOM), 'step_down', { p_room_id: ROOM }, null],
    ['removeMember', () => settings.removeMember(ROOM, ELIF), 'remove_member', { p_room_id: ROOM, p_user_id: ELIF }, null],
    ['transferCreatorRole', () => settings.transferCreatorRole(ROOM, ELIF), 'transfer_creator_role', { p_room_id: ROOM, p_user_id: ELIF }, null],
    ['leaveRoom', () => settings.leaveRoom(ROOM, ELIF), 'leave_room', { p_room_id: ROOM, p_new_creator_id: ELIF }, 'left'],
    ['deleteRoom', () => settings.deleteRoom(ROOM), 'delete_room', { p_room_id: ROOM }, null],
  ] as const)('%s', async (_name, call, fn, params, answer) => {
    rpc.mockResolvedValue({ data: answer, error: null })
    await call()
    expect(rpc).toHaveBeenCalledExactlyOnceWith(fn, params)
  })

  it('setOwnerRole can take the role away', async () => {
    rpc.mockResolvedValue({ data: 'member', error: null })
    await expect(settings.setOwnerRole(ROOM, ELIF, false)).resolves.toBe('member')
    expect(rpc).toHaveBeenCalledWith('set_owner_role', { p_room_id: ROOM, p_user_id: ELIF, p_is_owner: false })
  })

  it('leaveRoom without a successor sends null', async () => {
    rpc.mockResolvedValue({ data: 'room_deleted', error: null })
    await expect(settings.leaveRoom(ROOM, null)).resolves.toBe('room_deleted')
    expect(rpc).toHaveBeenCalledWith('leave_room', { p_room_id: ROOM, p_new_creator_id: null })
  })
})

describe('answers and errors', () => {
  it.each([
    ['renameRoom', () => settings.renameRoom(ROOM, 'Owls')],
    ['setMemberLimit', () => settings.setMemberLimit(ROOM, 2)],
    ['regenerateInviteLink', () => settings.regenerateInviteLink(ROOM)],
    ['setOwnerRole', () => settings.setOwnerRole(ROOM, ELIF, true)],
    ['stepDown', () => settings.stepDown(ROOM)],
    ['removeMember', () => settings.removeMember(ROOM, ELIF)],
    ['transferCreatorRole', () => settings.transferCreatorRole(ROOM, ELIF)],
    ['leaveRoom', () => settings.leaveRoom(ROOM, null)],
    ['deleteRoom', () => settings.deleteRoom(ROOM)],
  ] as const)('%s: a database error becomes its code', async (_name, call) => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'not_room_owner' } })
    const failure = call()
    await expect(failure).rejects.toBeInstanceOf(ApiError)
    await expect(failure).rejects.toMatchObject({ code: 'not_room_owner' })
  })

  it('an unknown error is "unknown", never raw database text', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied for table rooms' } })
    await expect(settings.deleteRoom(ROOM)).rejects.toMatchObject({ code: 'unknown' })
  })

  it('an unexpected answer is refused', async () => {
    rpc.mockResolvedValue({ data: 'gone', error: null })
    await expect(settings.leaveRoom(ROOM, null)).rejects.toThrow(/Invalid option/)
    rpc.mockResolvedValue({ data: 'admin', error: null })
    await expect(settings.setOwnerRole(ROOM, ELIF, true)).rejects.toThrow(/Invalid option/)
  })
})
