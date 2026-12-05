import { rpc, must, inviteToken } from '../tests/integration/rpc.ts'
import { createUsers } from '../tests/localStack.ts'
import { expect, test, type Page } from './fixtures.ts'
import { pendingInviteOf, signedInPage } from './session.ts'

// P3-06 (task 055): the Rooms page, create room and the invite flow (UI_UX.md §2.5, §3.2).
// Users come from the local Auth admin API (K13); most browsers start signed in with the
// user's API session (e2e/session.ts) to stay under the local sign-in limit. Room set-up
// that has no UI yet (remove, regenerate, delete: P3-08) goes through the API.

const INVALID = 'This invite link is invalid or no longer works. Ask a member for a new link.'
const ROOM_URL = /\/rooms\/[0-9a-f-]{36}$/

function baseOf(baseURL: string | undefined): string {
  if (!baseURL) throw new Error('no baseURL')
  return baseURL
}

/** Resolves once the page's private channel user:<uid> has been joined (phx_reply ok). */
function userChannelJoined(page: Page, userId: string): Promise<void> {
  return new Promise((resolve) => {
    page.on('websocket', (socket) => {
      socket.on('framereceived', ({ payload }) => {
        const text = typeof payload === 'string' ? payload : payload.toString()
        if (text.includes(`realtime:user:${userId}`) && text.includes('phx_reply') && text.includes('"ok"')) resolve()
      })
    })
  })
}

test('create a room, copy its link, a second user joins by it', async ({ browser, baseURL }) => {
  test.setTimeout(90_000)
  const [a, b] = await createUsers(2, 'e2e')

  const pageA = await signedInPage(browser, baseOf(baseURL), a)
  await pageA.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await pageA.goto('/rooms')
  await expect(pageA.getByRole('heading', { level: 1, name: 'Rooms' })).toBeVisible()
  await expect(pageA.getByText('You are not in a room yet.', { exact: false })).toBeVisible()

  // Create room: the limit is pre-filled with 10; the room page opens with the link highlighted.
  await pageA.getByRole('button', { name: 'Create room' }).click()
  const dialog = pageA.getByRole('dialog', { name: 'Create a room' })
  await expect(dialog.getByLabel('Member limit')).toHaveValue('10')
  await expect(dialog.getByLabel('Room name')).toBeFocused()
  await dialog.getByLabel('Room name').fill('  Study Owls  ')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(pageA).toHaveURL(ROOM_URL)
  await expect(pageA.getByRole('heading', { level: 1 })).toHaveText('Study Owls')
  await expect(pageA.getByText('1 of 10 members')).toBeVisible()

  // The link is masked, Copy has the focus; Copy and Show give the same link (U14).
  const card = pageA.getByRole('region', { name: 'Invite link' })
  await expect(card.getByText('Your room is ready.', { exact: false })).toBeVisible()
  await expect(card.getByRole('button', { name: 'Copy link' })).toBeFocused()
  await expect(card.getByTestId('invite-link')).toHaveCount(0)
  await card.getByRole('button', { name: 'Copy link' }).click()
  await expect(card.getByRole('status')).toHaveText('Copied')
  const link = await pageA.evaluate(() => navigator.clipboard.readText())
  expect(link).toMatch(/\/invite\/[A-Za-z0-9_-]{43}$/)
  await card.getByRole('button', { name: 'Show' }).click()
  await expect(card.getByTestId('invite-link')).toHaveText(link)

  // B, signed in, opens the link: the token leaves the address bar, B confirms and joins.
  const pageB = await signedInPage(browser, baseOf(baseURL), b)
  await pageB.goto(new URL(link).pathname)
  await expect(pageB).toHaveURL(/\/invite$/)
  await expect(pageB.getByText('Join the Study Owls room?')).toBeVisible()
  await expect(pageB.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await pageB.getByRole('button', { name: 'Join' }).click()
  await expect(pageB).toHaveURL(ROOM_URL)
  expect(await pendingInviteOf(pageB)).toBeNull()
  const members = pageB.getByRole('region', { name: 'Members' })
  // Each item: initial, name, badges as words, status (task 057; the order depends on Presence).
  await expect(members.getByRole('listitem')).toHaveCount(2)
  await expect(members.getByRole('listitem').filter({ hasText: a.username })).toHaveText(
    new RegExp(`^.${a.username}OwnerCreator(Online|Offline)$`),
  )
  await expect(members.getByRole('listitem').filter({ hasText: b.username })).toHaveText(
    new RegExp(`^.${b.username} \\(you\\)Online$`),
  )

  // Already a member: the link goes straight to the room (task 050, P3).
  await pageB.goto(new URL(link).pathname)
  await expect(pageB).toHaveURL(ROOM_URL)

  // A's list: the room with two members.
  await pageA.goto('/rooms')
  const list = pageA.getByRole('list', { name: 'Your rooms' })
  await expect(list.getByRole('link', { name: 'Study Owls' })).toBeVisible()
  await expect(list.getByText('2 of 10 members')).toBeVisible()
})

test('a signed-out user keeps the invite through sign-in, and through sign-up', async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000)
  const [a, c] = await createUsers(2, 'e2e')
  const roomId = await must<string>(rpc(a, 'create_room', { p_name: 'Night Owls', p_member_limit: 5 }))
  const token = await inviteToken(a, roomId)

  // Signed out: the token is gone from the address bar at once and waits in session storage.
  await page.goto(`/invite/${token}`)
  await expect(page).toHaveURL(/\/sign-in$/)
  expect(page.url()).not.toContain(token)
  // Replaced, not added: the tab's history holds about:blank and this page only.
  expect(await page.evaluate(() => window.history.length)).toBe(2)
  expect(await pendingInviteOf(page)).toContain(token)
  expect(await page.evaluate(() => JSON.stringify(window.localStorage))).not.toContain(token)
  await expect(page.getByText('You have a room invite.', { exact: false })).toBeVisible()

  await page.getByLabel('Email').fill(c.email)
  await page.getByLabel('Password').fill(c.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/invite$/)
  await page.getByRole('button', { name: 'Join' }).click()
  await expect(page).toHaveURL(`/rooms/${roomId}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Night Owls')
  expect(await pendingInviteOf(page)).toBeNull()

  // A new person: from sign-in to sign-up (which drops the router state); the invite stays.
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const fresh = await context.newPage()
  await fresh.goto(`${baseOf(baseURL)}/invite/${token}`)
  await expect(fresh).toHaveURL(/\/sign-in$/)
  await fresh.getByRole('link', { name: 'Sign up' }).click()
  await expect(fresh.getByRole('heading', { level: 1, name: 'Sign up' })).toBeVisible()
  await expect(fresh.getByText('You have a room invite.', { exact: false })).toBeVisible()
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  await fresh.getByLabel('Email').fill(`e2e-${id}@example.com`)
  await fresh.getByLabel('Password').fill('e2e-pass-123')
  await fresh.getByLabel('Username').fill(`e2e_${id}`.slice(0, 20))
  await expect(fresh.getByText('This username is available')).toBeVisible()
  await fresh.getByRole('button', { name: 'Create account' }).click()
  await expect(fresh).toHaveURL(/\/invite$/)
  await expect(fresh.getByText('Join the Night Owls room?')).toBeVisible()
  await fresh.getByRole('button', { name: 'Join' }).click()
  await expect(fresh).toHaveURL(new RegExp(`/rooms/${roomId}$`))
  await expect(fresh.getByText('3 of 5 members')).toBeVisible()
  await context.close()
})

test('invalid and regenerated links read the same; Cancel goes home and drops the invite', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000)
  const [a, b] = await createUsers(2, 'e2e')
  const roomId = await must<string>(rpc(a, 'create_room', { p_name: 'Quiet Room', p_member_limit: 10 }))
  const oldToken = await inviteToken(a, roomId)
  const page = await signedInPage(browser, baseOf(baseURL), b)

  for (const path of ['/invite/not-a-token', `/invite/${'A'.repeat(43)}`]) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/invite$/)
    await expect(page.getByRole('alert')).toHaveText(INVALID)
    expect(await pendingInviteOf(page)).toBeNull()
  }

  // A makes a new link (U3): the old one stops at once, with the same message (F7).
  const newToken = await must<string>(rpc(a, 'regenerate_invite_link', { p_room_id: roomId }))
  await page.goto(`/invite/${oldToken}`)
  await expect(page.getByRole('alert')).toHaveText(INVALID)
  expect(await pendingInviteOf(page)).toBeNull()

  await page.goto(`/invite/${newToken}`)
  await expect(page.getByText('Join the Quiet Room room?')).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page).toHaveURL(/\/$/)
  expect(await pendingInviteOf(page)).toBeNull()
  // Nothing was joined.
  await page.goto('/rooms')
  await expect(page.getByText('You are not in a room yet.', { exact: false })).toBeVisible()
})

test('a full room and the 10-room limit', async ({ browser, baseURL }) => {
  test.setTimeout(120_000)
  const [a, b] = await createUsers(2, 'e2e')
  const full = await must<string>(rpc(a, 'create_room', { p_name: 'Solo', p_member_limit: 1 }))
  const open = await must<string>(rpc(a, 'create_room', { p_name: 'Open', p_member_limit: 10 }))
  const page = await signedInPage(browser, baseOf(baseURL), b)

  await page.goto(`/invite/${await inviteToken(a, full)}`)
  await page.getByRole('button', { name: 'Join' }).click()
  await expect(page.getByRole('alert')).toHaveText('This room is full. An owner can raise its limit.')
  expect(await pendingInviteOf(page)).toBeNull()

  for (let i = 1; i <= 10; i += 1) await must(rpc(b, 'create_room', { p_name: `Room ${String(i).padStart(2, '0')}`, p_member_limit: 2 }))
  const limitText = 'You are already in 10 rooms. Leave one to join or create another.'

  await page.goto('/rooms')
  const list = page.getByRole('list', { name: 'Your rooms' })
  await expect(list.getByRole('heading')).toHaveText(Array.from({ length: 10 }, (_, i) => `Room ${String(i + 1).padStart(2, '0')}`))
  await page.getByRole('button', { name: 'Create room' }).click()
  const dialog = page.getByRole('dialog', { name: 'Create a room' })
  await dialog.getByLabel('Room name').fill('Eleventh')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog.getByRole('alert')).toHaveText(limitText)

  await page.goto(`/invite/${await inviteToken(a, open)}`)
  await page.getByRole('button', { name: 'Join' }).click()
  await expect(page.getByRole('alert')).toHaveText(limitText)
})

// Each step starts on a freshly loaded page whose channel has just joined, so an earlier step's
// refetch (or the session refresh after a closed membership, R5 (b)) cannot stand in for the
// event under test: removal arrives as an UPDATE of the user's row, deletion as a DELETE that
// carries only the membership id (SECURITY.md §2.7).
async function openJoined(page: Page, userId: string, path: string) {
  const joined = userChannelJoined(page, userId)
  await page.goto(path)
  await joined
  await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true))
}

const noReload = (page: Page) => page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)

test('the rooms list follows removal live', async ({ browser, baseURL }) => {
  test.setTimeout(90_000)
  const [a, b] = await createUsers(2, 'e2e')
  const alpha = await must<string>(rpc(a, 'create_room', { p_name: 'Alpha', p_member_limit: 10 }))
  const beta = await must<string>(rpc(a, 'create_room', { p_name: 'Beta', p_member_limit: 10 }))
  await must(rpc(b, 'join_room', { p_token: await inviteToken(a, alpha) }))
  await must(rpc(b, 'join_room', { p_token: await inviteToken(a, beta) }))

  const page = await signedInPage(browser, baseOf(baseURL), b)
  await openJoined(page, b.id, '/rooms')
  const list = page.getByRole('list', { name: 'Your rooms' })
  await expect(list.getByRole('heading')).toHaveText(['Alpha', 'Beta'])

  // Removed from Alpha: the card goes, without a reload or a refocus.
  await must(rpc(a, 'remove_member', { p_room_id: alpha, p_user_id: b.id }))
  await expect(list.getByRole('heading')).toHaveText(['Beta'], { timeout: 10_000 })
  expect(await noReload(page)).toBe(true)
})

test('the room page follows the deletion of the room live', async ({ browser, baseURL }) => {
  test.setTimeout(90_000)
  const [a, b] = await createUsers(2, 'e2e')
  const beta = await must<string>(rpc(a, 'create_room', { p_name: 'Beta', p_member_limit: 10 }))
  await must(rpc(b, 'join_room', { p_token: await inviteToken(a, beta) }))

  const page = await signedInPage(browser, baseOf(baseURL), b)
  await openJoined(page, b.id, `/rooms/${beta}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Beta')

  // A deletes the room: one alert, focus on the heading.
  await must(rpc(a, 'delete_room', { p_room_id: beta }))
  await expect(page.getByRole('alert')).toHaveText(
    'You are no longer a member of this room, or it no longer exists.',
    { timeout: 10_000 },
  )
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  expect(await noReload(page)).toBe(true)
})
