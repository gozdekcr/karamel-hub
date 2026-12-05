import { MEMBER_LIMIT_MAX, MEMBER_LIMIT_MIN } from './roomList'

// What the room settings dialog shows to whom (P3-08, task 058; ADR-0041's permission table,
// report 047 §2.5). The database enforces every rule; this only hides what the viewer cannot
// do. Pure TypeScript (ADR-0002).

/** The viewer's standing in the room: the creator-role holder is always an owner. */
export type ViewerRole = 'member' | 'owner' | 'creator'

export function viewerRoleOf(role: 'owner' | 'member', isCreator: boolean): ViewerRole {
  if (isCreator) return 'creator'
  return role === 'owner' ? 'owner' : 'member'
}

export type RoomActions = {
  rename: boolean
  setLimit: boolean
  newLink: boolean
  manageMembers: boolean
  /** Only an owner who does not hold the creator role (ADR-0041 note 3). */
  stepDown: boolean
  handOver: boolean
  deleteRoom: boolean
  /** Everyone can leave; the creator-role holder names a successor. */
  leave: true
}

export function roomActions(viewer: ViewerRole): RoomActions {
  const owner = viewer !== 'member'
  const creator = viewer === 'creator'
  return {
    rename: owner,
    setLimit: owner,
    newLink: owner,
    manageMembers: owner,
    stepDown: viewer === 'owner',
    handOver: creator,
    deleteRoom: creator,
    leave: true,
  }
}

export type MemberTarget = { role: 'owner' | 'member'; isCreator: boolean; isYou: boolean }

export type MemberActions = { makeOwner: boolean; removeOwnerRole: boolean; remove: boolean }

const NONE: MemberActions = { makeOwner: false, removeOwnerRole: false, remove: false }

/** Actions on another member's row; never on oneself, never on the creator-role holder. */
export function memberActions(viewer: ViewerRole, target: MemberTarget): MemberActions {
  if (viewer === 'member' || target.isYou || target.isCreator) return NONE
  return { makeOwner: target.role === 'member', removeOwnerRole: target.role === 'owner', remove: true }
}

/** The member limit an owner can choose: not below the member count (ADR-0038). */
export function limitBounds(memberCount: number): { min: number; max: number } {
  return { min: Math.min(MEMBER_LIMIT_MAX, Math.max(MEMBER_LIMIT_MIN, memberCount)), max: MEMBER_LIMIT_MAX }
}

/**
 * Which leave dialog: the last member deletes the room; the creator-role holder with others
 * chooses a successor; anyone else just leaves.
 */
export type LeaveKind = 'last' | 'creator' | 'plain'

export function leaveKind(viewer: ViewerRole, memberCount: number): LeaveKind {
  if (memberCount <= 1) return 'last'
  return viewer === 'creator' ? 'creator' : 'plain'
}
