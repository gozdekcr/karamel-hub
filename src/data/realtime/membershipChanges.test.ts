import { describe, expect, it } from 'vitest'
import { membershipEffect, type MembershipChange } from './membershipChanges'

const me = 'user-1'
const own = new Set(['m-1', 'm-2'])
const change = (eventType: MembershipChange['eventType'], row: Record<string, unknown>): MembershipChange =>
  eventType === 'DELETE' ? { eventType, new: {}, old: row } : { eventType, new: row, old: {} }

describe('membershipEffect', () => {
  it('own insert (joined elsewhere): refetch', () => {
    expect(membershipEffect(change('INSERT', { id: 'm-3', user_id: me, left_at: null }), me, own)).toBe('refetch')
  })

  it('own update without an end (role changed): refetch', () => {
    expect(membershipEffect(change('UPDATE', { id: 'm-1', user_id: me, left_at: null }), me, own)).toBe('refetch')
  })

  it('own membership ended (removed or left): closed', () => {
    expect(
      membershipEffect(change('UPDATE', { id: 'm-1', user_id: me, left_at: '2026-12-04T10:00:00Z' }), me, own),
    ).toBe('closed')
  })

  it("another user's row: none", () => {
    expect(membershipEffect(change('INSERT', { id: 'm-9', user_id: 'user-2' }), me, own)).toBe('none')
    expect(membershipEffect(change('UPDATE', { id: 'm-9', user_id: 'user-2', left_at: 'x' }), me, own)).toBe('none')
  })

  it('delete of an own membership (room deleted): closed', () => {
    expect(membershipEffect(change('DELETE', { id: 'm-2' }), me, own)).toBe('closed')
  })

  it('delete of an id the client does not hold (anyone else, SECURITY §2.7): none', () => {
    expect(membershipEffect(change('DELETE', { id: 'm-9' }), me, own)).toBe('none')
    expect(membershipEffect(change('DELETE', {}), me, own)).toBe('none')
    expect(membershipEffect(change('DELETE', { id: 'm-1' }), me, new Set())).toBe('none')
  })
})
