import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearPendingInvite, pendingInvite, savePendingInvite } from './pendingInvite'

// The pending invite lives in the tab's session storage (K12; task 055). Vitest runs in Node,
// so a small Storage stands in for window.sessionStorage.

const TOKEN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJ-_01234'
const KEY = 'karamel.pendingInvite'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  }
}

let session: ReturnType<typeof memoryStorage>
let local: ReturnType<typeof memoryStorage>

beforeEach(() => {
  session = memoryStorage()
  local = memoryStorage()
  vi.stubGlobal('window', { sessionStorage: session, localStorage: local })
})
afterEach(() => vi.unstubAllGlobals())

describe('pending invite storage', () => {
  it('keeps a well-formed token in session storage only', () => {
    expect(savePendingInvite(TOKEN, 1000)).toBe(true)
    expect(pendingInvite(1000)).toBe(TOKEN)
    expect(local.map.size).toBe(0)
    expect(JSON.parse(session.map.get(KEY)!)).toEqual({ token: TOKEN, savedAt: 1000 })
  })

  it('stores nothing for a malformed token', () => {
    expect(savePendingInvite('not-a-token')).toBe(false)
    expect(session.map.size).toBe(0)
  })

  it('removes an expired entry when it is read', () => {
    savePendingInvite(TOKEN, 0)
    expect(pendingInvite(60 * 60 * 1000)).toBeNull()
    expect(session.map.has(KEY)).toBe(false)
  })

  it('removes a broken entry when it is read', () => {
    session.map.set(KEY, '{broken')
    expect(pendingInvite()).toBeNull()
    expect(session.map.has(KEY)).toBe(false)
  })

  it('clears', () => {
    savePendingInvite(TOKEN)
    clearPendingInvite()
    expect(pendingInvite()).toBeNull()
  })

  it('works without storage (blocked): nothing kept, nothing thrown', () => {
    vi.stubGlobal('window', {
      get sessionStorage(): Storage {
        throw new Error('SecurityError')
      },
    })
    expect(savePendingInvite(TOKEN)).toBe(true)
    expect(pendingInvite()).toBeNull()
    expect(() => clearPendingInvite()).not.toThrow()
  })
})
