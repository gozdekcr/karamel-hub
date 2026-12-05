import { describe, expect, it } from 'vitest'
import { leaveKind, limitBounds, memberActions, roomActions, viewerRoleOf, type ViewerRole } from './roomPermissions'

// ADR-0041's permission table, as the settings dialog shows it (task 058).

describe('viewerRoleOf', () => {
  it('the creator-role holder first, then the stored role', () => {
    expect(viewerRoleOf('owner', true)).toBe('creator')
    expect(viewerRoleOf('owner', false)).toBe('owner')
    expect(viewerRoleOf('member', false)).toBe('member')
  })
})

describe('roomActions', () => {
  const table: [ViewerRole, Record<string, boolean>][] = [
    ['member', { rename: false, setLimit: false, newLink: false, manageMembers: false, stepDown: false, handOver: false, deleteRoom: false }],
    ['owner', { rename: true, setLimit: true, newLink: true, manageMembers: true, stepDown: true, handOver: false, deleteRoom: false }],
    ['creator', { rename: true, setLimit: true, newLink: true, manageMembers: true, stepDown: false, handOver: true, deleteRoom: true }],
  ]
  it.each(table)('%s', (viewer, expected) => {
    expect(roomActions(viewer)).toEqual({ ...expected, leave: true })
  })
})

describe('memberActions', () => {
  const member = { role: 'member', isCreator: false, isYou: false } as const
  const owner = { role: 'owner', isCreator: false, isYou: false } as const
  const creator = { role: 'owner', isCreator: true, isYou: false } as const

  it('a member acts on nobody', () => {
    for (const target of [member, owner, creator]) {
      expect(memberActions('member', target)).toEqual({ makeOwner: false, removeOwnerRole: false, remove: false })
    }
  })

  it.each<ViewerRole>(['owner', 'creator'])('%s: make a member an owner, or remove them', (viewer) => {
    expect(memberActions(viewer, member)).toEqual({ makeOwner: true, removeOwnerRole: false, remove: true })
  })

  it.each<ViewerRole>(['owner', 'creator'])('%s: take another owner\'s role, or remove them', (viewer) => {
    expect(memberActions(viewer, owner)).toEqual({ makeOwner: false, removeOwnerRole: true, remove: true })
  })

  it('the creator-role holder is protected from every owner', () => {
    expect(memberActions('owner', creator)).toEqual({ makeOwner: false, removeOwnerRole: false, remove: false })
  })

  it('never on oneself (step down is separate)', () => {
    expect(memberActions('owner', { ...owner, isYou: true })).toEqual({ makeOwner: false, removeOwnerRole: false, remove: false })
    expect(memberActions('creator', { ...creator, isYou: true })).toEqual({ makeOwner: false, removeOwnerRole: false, remove: false })
  })
})

describe('limitBounds', () => {
  it('from the member count to 20', () => {
    expect(limitBounds(5)).toEqual({ min: 5, max: 20 })
    expect(limitBounds(20)).toEqual({ min: 20, max: 20 })
  })
  it('at least 1', () => {
    expect(limitBounds(0)).toEqual({ min: 1, max: 20 })
  })
})

describe('leaveKind', () => {
  it('the last member deletes the room, whatever the role', () => {
    expect(leaveKind('creator', 1)).toBe('last')
    expect(leaveKind('member', 1)).toBe('last')
  })
  it('the creator-role holder with others chooses a successor', () => {
    expect(leaveKind('creator', 2)).toBe('creator')
  })
  it('owners and members just leave', () => {
    expect(leaveKind('owner', 3)).toBe('plain')
    expect(leaveKind('member', 2)).toBe('plain')
  })
})
