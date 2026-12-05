import { inviteToken, must, rpc } from '../tests/integration/rpc.ts'
import { createUsers, type TestUser } from '../tests/localStack.ts'
import type { Browser } from '@playwright/test'
import { expect, test, type Page } from './fixtures.ts'
import { signedInPage } from './session.ts'

// P3-08 (task 058): the room settings dialog with three users (UI_UX.md §2.6; ADR-0041). A holds
// the creator role, B is an owner, C a member. Each page waits for its private channels, so a
// change seen on another page comes from a Realtime event, not a load; a marker on window
// proves that no reload happened.

function baseOf(baseURL: string | undefined): string {
  if (!baseURL) throw new Error('no baseURL')
  return baseURL
}

/** Resolves once the channel is joined and its Postgres Changes subscription confirmed. */
function channelJoined(page: Page, topic: string): Promise<void> {
  return new Promise((resolve) => {
    page.on('websocket', (socket) => {
      socket.on('framereceived', ({ payload }) => {
        const text = typeof payload === 'string' ? payload : payload.toString()
        if (text.includes(`"realtime:${topic}"`) && text.includes('Subscribed to PostgreSQL')) resolve()
      })
    })
  })
}

async function openRoom(browser: Browser, baseURL: string, user: TestUser, roomId: string): Promise<Page> {
  const page = await signedInPage(browser, baseURL, user)
  const joined = Promise.all([channelJoined(page, `user:${user.id}`), channelJoined(page, `room:${roomId}`)])
  await page.goto(`/rooms/${roomId}`)
  await joined
  await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true))
  return page
}

const noReload = (page: Page) => page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)

/** A room of A (creator) with B (owner) and C (member). */
async function roomOf(a: TestUser, b: TestUser, c: TestUser, name: string): Promise<string> {
  const roomId = await must<string>(rpc(a, 'create_room', { p_name: name, p_member_limit: 10 }))
  for (const user of [b, c]) await must(rpc(user, 'join_room', { p_token: await inviteToken(a, roomId) }))
  await must(rpc(a, 'set_owner_role', { p_room_id: roomId, p_user_id: b.id, p_is_owner: true }))
  return roomId
}

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Room settings' }).click()
  const dialog = page.getByRole('dialog', { name: /^Room settings/ })
  await expect(dialog).toBeVisible()
  // The dialog starts on its title (report 047 §3.4).
  await expect(dialog.getByRole('heading', { level: 2 })).toBeFocused()
  return dialog
}

const memberItem = (page: Page, name: string) =>
  page.getByRole('region', { name: 'Members' }).getByRole('listitem').filter({ hasText: name })

test('each role sees only its controls', async ({ browser, baseURL }) => {
  test.setTimeout(120_000)
  const [a, b, c] = await createUsers(3, 'e2e')
  const roomId = await roomOf(a, b, c, 'Role Owls')

  // C, a member: the limit read-only and Leave room.
  const pageC = await openRoom(browser, baseOf(baseURL), c, roomId)
  const dialogC = await openSettings(pageC)
  await expect(dialogC).toContainText('Up to 10 members (now 3). Owners can change it.')
  await expect(dialogC.getByRole('button', { name: 'Leave room' })).toBeVisible()
  for (const hidden of ['Save room name', 'Save member limit', 'Make a new link', 'Hand over', 'Delete room', 'Step down']) {
    await expect(dialogC.getByRole('button', { name: hidden })).toHaveCount(0)
  }
  await expect(dialogC.getByRole('textbox', { name: 'Room name' })).toHaveCount(0)
  await expect(dialogC.getByRole('heading', { name: 'Members' })).toHaveCount(0)

  // B, an owner: name, limit, link, member actions; never on A (creator protected); Step down.
  const pageB = await openRoom(browser, baseOf(baseURL), b, roomId)
  const dialogB = await openSettings(pageB)
  await expect(dialogB.getByRole('textbox', { name: 'Room name' })).toHaveValue('Role Owls')
  await expect(dialogB.getByRole('spinbutton', { name: 'Member limit' })).toHaveValue('10')
  await expect(dialogB.getByRole('button', { name: 'Make a new link' })).toBeVisible()
  await expect(dialogB.getByRole('button', { name: `Make owner: ${c.username}` })).toBeVisible()
  await expect(dialogB.getByRole('button', { name: `Remove: ${c.username}` })).toBeVisible()
  await expect(dialogB.getByRole('button', { name: new RegExp(a.username) })).toHaveCount(0)
  await expect(dialogB.getByRole('button', { name: 'Step down' })).toBeVisible()
  await expect(dialogB.getByRole('button', { name: 'Delete room' })).toHaveCount(0)
  await expect(dialogB.getByRole('combobox', { name: 'Hand the creator role to' })).toHaveCount(0)

  // A, the creator-role holder: also the creator role and delete; no Step down; acts on B.
  const pageA = await openRoom(browser, baseOf(baseURL), a, roomId)
  const dialogA = await openSettings(pageA)
  await expect(dialogA.getByRole('combobox', { name: 'Hand the creator role to' })).toBeVisible()
  await expect(dialogA.getByRole('button', { name: 'Delete room' })).toBeVisible()
  await expect(dialogA.getByRole('button', { name: 'Step down' })).toHaveCount(0)
  await expect(dialogA).toContainText('To step down to member, hand over the creator role first.')
  await expect(dialogA.getByRole('button', { name: `Remove owner role: ${b.username}` })).toBeVisible()
  await expect(dialogA.getByRole('button', { name: `Remove: ${b.username}` })).toBeVisible()

  // Esc closes the dialog; focus goes back to its button.
  await pageA.keyboard.press('Escape')
  await expect(dialogA).toHaveCount(0)
  await expect(pageA.getByRole('button', { name: 'Room settings' })).toBeFocused()
})

test('owner actions: roles live, rename, limit, new link, removal with a confirmation', async ({ browser, baseURL }) => {
  test.setTimeout(150_000)
  const [a, b, c] = await createUsers(3, 'e2e')
  const roomId = await roomOf(a, b, c, 'Busy Owls')
  const oldToken = await inviteToken(a, roomId)

  const pageA = await openRoom(browser, baseOf(baseURL), a, roomId)
  const pageB = await openRoom(browser, baseOf(baseURL), b, roomId)
  const pageC = await openRoom(browser, baseOf(baseURL), c, roomId)
  const dialogA = await openSettings(pageA)
  const dialogC = await openSettings(pageC)
  const status = dialogA.getByRole('status')

  // A makes C an owner: C's open dialog gains the owner controls without a reload (Q7 (a)).
  await dialogA.getByRole('button', { name: `Make owner: ${c.username}` }).click()
  await expect(status).toHaveText(`${c.username} is now an owner.`)
  await expect(dialogC.getByRole('button', { name: 'Make a new link' })).toBeVisible({ timeout: 10_000 })
  await expect(memberItem(pageB, c.username)).toContainText('Owner', { timeout: 10_000 })

  // C focuses an owner control; A takes the role back: the control goes, focus to the title.
  await dialogC.getByRole('button', { name: 'Make a new link' }).focus()
  await dialogA.getByRole('button', { name: `Remove owner role: ${c.username}` }).click()
  await expect(status).toHaveText(`${c.username} is no longer an owner.`)
  await expect(dialogC.getByRole('button', { name: 'Make a new link' })).toHaveCount(0, { timeout: 10_000 })
  await expect(dialogC.getByRole('heading', { level: 2 })).toBeFocused()
  await pageC.keyboard.press('Escape')

  // Rename: trimmed; the page title and the dialog title follow.
  const name = dialogA.getByRole('textbox', { name: 'Room name' })
  await name.fill('   ')
  await dialogA.getByRole('button', { name: 'Save room name' }).click()
  await expect(dialogA.getByText('A room name has 1 to 50 characters.')).toBeVisible()
  await name.fill('  Quiet Owls  ')
  await dialogA.getByRole('button', { name: 'Save room name' }).click()
  await expect(status).toHaveText('Name saved.')
  await expect(pageA.getByRole('heading', { level: 1 })).toHaveText('Quiet Owls')
  await expect(dialogA.getByRole('heading', { level: 2 })).toHaveText('Room settings — Quiet Owls')

  // Limit: below the member count is refused before a call; 3 is saved.
  const limit = dialogA.getByRole('spinbutton', { name: 'Member limit' })
  await expect(dialogA).toContainText('You can set 3–20 (the room has 3 members).')
  await limit.fill('2')
  await dialogA.getByRole('button', { name: 'Save member limit' }).click()
  await expect(dialogA.getByText("The limit can't be lower than the number of members.")).toBeVisible()
  await limit.fill('3')
  await dialogA.getByRole('button', { name: 'Save member limit' }).click()
  await expect(status).toHaveText('Member limit saved: 3.')
  // The page's Members card (the dialog has a Members section too).
  await expect(pageA.getByRole('region', { name: 'Members' }).first()).toContainText('3 of 3 members')

  // A new link: the old one stops at once.
  await dialogA.getByRole('button', { name: 'Make a new link' }).click()
  await expect(status).toHaveText('New link made. Share it again.')
  const preview = await rpc(c, 'get_invite_room_name', { p_token: oldToken })
  expect(preview.error?.message).toBe('invite_invalid')

  // Remove C: a confirmation that starts on Cancel; Cancel changes nothing.
  await dialogA.getByRole('button', { name: `Remove: ${c.username}` }).click()
  const confirm = pageA.getByRole('dialog', { name: `Remove ${c.username} from Quiet Owls?` })
  await expect(confirm).toContainText('They can rejoin only with an invite link.')
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await expect(confirm).toHaveCount(0)
  await expect(memberItem(pageB, c.username)).toHaveCount(1)

  await dialogA.getByRole('button', { name: `Remove: ${c.username}` }).click()
  await confirm.getByRole('button', { name: 'Remove' }).click()
  await expect(status).toHaveText(`${c.username} was removed. The invite link was renewed.`)
  // C is told; B, another member, sees it live (ADR-0041's 1-minute window, Q4 (a)).
  await expect(pageC.getByRole('alert')).toHaveText('You are no longer a member of this room, or it no longer exists.', {
    timeout: 10_000,
  })
  await expect(memberItem(pageB, c.username)).toHaveCount(0, { timeout: 10_000 })
  await expect(dialogA.getByRole('button', { name: `Remove: ${c.username}` })).toHaveCount(0)
  for (const page of [pageA, pageB, pageC]) expect(await noReload(page)).toBe(true)
})

test('the creator hands over, steps down; leaving with a successor; the last member deletes', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(150_000)
  const [a, b, c] = await createUsers(3, 'e2e')
  const roomId = await roomOf(a, b, c, 'Moving Owls')

  const pageA = await openRoom(browser, baseOf(baseURL), a, roomId)
  const pageB = await openRoom(browser, baseOf(baseURL), b, roomId)
  const dialogA = await openSettings(pageA)

  // Hand over to B, with a confirmation; A stays an owner and can now step down.
  await dialogA.getByRole('combobox', { name: 'Hand the creator role to' }).selectOption({ label: b.username })
  await dialogA.getByRole('button', { name: 'Hand over' }).click()
  const handOver = pageA.getByRole('dialog', { name: `Hand the creator role to ${b.username}?` })
  await expect(handOver.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await handOver.getByRole('button', { name: 'Hand over' }).click()
  await expect(dialogA.getByRole('status')).toHaveText(`${b.username} now holds the creator role. You stay an owner.`)
  await expect(dialogA.getByRole('button', { name: 'Delete room' })).toHaveCount(0)
  await expect(memberItem(pageB, b.username)).toContainText('Creator', { timeout: 10_000 })

  await dialogA.getByRole('button', { name: 'Step down' }).click()
  const stepDown = pageA.getByRole('dialog', { name: 'Step down to member?' })
  await stepDown.getByRole('button', { name: 'Step down' }).click()
  await expect(dialogA.getByRole('status')).toHaveText('You are now a member.')
  await expect(dialogA).toContainText('Up to 10 members (now 3).')
  await pageA.keyboard.press('Escape')

  // B, now the creator-role holder, leaves: a successor is required.
  const dialogB = await openSettings(pageB)
  await dialogB.getByRole('button', { name: 'Leave room' }).click()
  const leaveB = pageB.getByRole('dialog', { name: 'Leave Moving Owls?' })
  await expect(leaveB.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await leaveB.getByRole('button', { name: 'Leave', exact: true }).click()
  await expect(leaveB.getByRole('alert')).toHaveText('Choose who gets the creator role.')
  await leaveB.getByRole('combobox', { name: 'Who gets the creator role?' }).selectOption({ label: a.username })
  await leaveB.getByRole('button', { name: 'Leave', exact: true }).click()
  await expect(pageB).toHaveURL(/\/rooms$/)
  await expect(pageB.getByRole('status').filter({ hasText: 'You left Moving Owls.' })).toBeFocused()
  // A sees B go and holds the creator role, live.
  await expect(memberItem(pageA, b.username)).toHaveCount(0, { timeout: 10_000 })
  await expect(memberItem(pageA, a.username)).toContainText('Creator')

  // C leaves (plain), then A is the last member: leaving deletes the room.
  await must(rpc(c, 'leave_room', { p_room_id: roomId, p_new_creator_id: null }))
  await expect(memberItem(pageA, c.username)).toHaveCount(0, { timeout: 10_000 })
  const lastDialog = await openSettings(pageA)
  await lastDialog.getByRole('button', { name: 'Leave room' }).click()
  const leaveA = pageA.getByRole('dialog', { name: 'Leave Moving Owls?' })
  await expect(leaveA).toContainText('You are the last member. Leaving deletes the room.')
  await leaveA.getByRole('button', { name: 'Leave and delete' }).click()
  await expect(pageA.getByRole('status').filter({ hasText: 'Moving Owls was deleted.' })).toBeFocused()
  const { count } = await a.client.from('rooms').select('id', { count: 'exact', head: true }).eq('id', roomId)
  expect(count).toBe(0)
})

test('deleting asks for a confirmation (ADR-0041); the others see the room gone', async ({ browser, baseURL }) => {
  test.setTimeout(120_000)
  const [a, b, c] = await createUsers(3, 'e2e')
  const roomId = await roomOf(a, b, c, 'Doomed Owls')

  const pageA = await openRoom(browser, baseOf(baseURL), a, roomId)
  const pageB = await openRoom(browser, baseOf(baseURL), b, roomId)
  const dialogA = await openSettings(pageA)
  await expect(dialogA).toContainText('Deletes the room, its chat and its statistics for everyone. Nobody is notified.')

  // Esc closes only the confirmation.
  await dialogA.getByRole('button', { name: 'Delete room' }).click()
  const confirm = pageA.getByRole('dialog', { name: 'Delete Doomed Owls?' })
  await expect(confirm).toContainText('This cannot be undone')
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await pageA.keyboard.press('Escape')
  await expect(confirm).toHaveCount(0)
  await expect(dialogA).toBeVisible()
  await expect(dialogA.getByRole('button', { name: 'Delete room' })).toBeFocused()

  await dialogA.getByRole('button', { name: 'Delete room' }).click()
  await confirm.getByRole('button', { name: 'Delete room' }).click()
  await expect(pageA).toHaveURL(/\/rooms$/)
  await expect(pageA.getByRole('status').filter({ hasText: 'Doomed Owls was deleted.' })).toBeFocused()
  await expect(pageB.getByRole('alert')).toHaveText('You are no longer a member of this room, or it no longer exists.', {
    timeout: 10_000,
  })
  expect(await noReload(pageB)).toBe(true)
})
