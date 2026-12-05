import { inviteToken, must, rpc } from '../tests/integration/rpc.ts'
import { createUsers, type TestUser } from '../tests/localStack.ts'
import { expect, test, type Page } from './fixtures.ts'
import { signedInPage } from './session.ts'

// P3-09 (task 062): Home's "My rooms" card and the live Rooms page cards (UI_UX.md §2.2, §2.5).
// B acts through the API (the timer) or in a second browser (Presence); A watches Home live.
// Each page waits for its private channels to be ready before anything changes, so a refetch
// at load cannot stand in for a Realtime event; a marker on window proves no reload happened.

type Browser = import('@playwright/test').Browser

function baseOf(baseURL: string | undefined): string {
  if (!baseURL) throw new Error('no baseURL')
  return baseURL
}

/** Resolves once the channel with this topic has joined and streams changes (see roomPage.spec). */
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

/** Opens `path` signed in as `user`, once the user channel and these room channels are ready. */
async function openAs(browser: Browser, baseURL: string, user: TestUser, roomIds: string[], path = '/') {
  const page = await signedInPage(browser, baseURL, user)
  const joined = Promise.all([
    channelJoined(page, `user:${user.id}`),
    ...roomIds.map((id) => channelJoined(page, `room:${id}`)),
  ])
  await page.goto(path)
  await joined
  await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true))
  return page
}

const noReload = (page: Page) => page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)

async function roomOf(owner: TestUser, name: string, members: TestUser[], limit = 10): Promise<string> {
  const roomId = await must<string>(rpc(owner, 'create_room', { p_name: name, p_member_limit: limit }))
  const token = await inviteToken(owner, roomId)
  for (const member of members) await must(rpc(member, 'join_room', { p_token: token }))
  return roomId
}

const start = (user: TestUser) => must(rpc(user, 'start_session', { p_mode: 'free', p_course_id: null, p_task_id: null }))

const myRooms = (page: Page) => page.getByRole('region', { name: 'My rooms' })
const roomBlock = (page: Page, name: string) =>
  myRooms(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name }) })
// Durations on the cards use no-break spaces (they wrap after "·" only), so `\s`, not " ".
const line = (scope: ReturnType<Page['locator']>, name: string) => scope.getByRole('listitem').filter({ hasText: name })

test('B starts, pauses and ends a session, then opens and closes the app: A sees it live on Home and Rooms', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000)
  const [a, b] = await createUsers(2, 'mr')
  const roomId = await roomOf(a!, 'Live Owls', [b!])

  const page = await openAs(browser, baseOf(baseURL), a!, [roomId])
  const block = roomBlock(page, 'Live Owls')
  await expect(block.getByRole('link', { name: 'Live Owls' })).toHaveAttribute('href', `/rooms/${roomId}`)
  await expect(block.getByTestId('room-card-summary')).toHaveText('1 of 2 online · 0 studying')
  await expect(block).toContainText('Nobody online right now')
  await expect(block).not.toContainText(a!.username) // the viewer is not listed on Home
  await expect(myRooms(page).getByRole('link', { name: 'All rooms' })).toBeVisible()

  await start(b!)
  await expect(line(block, b!.username)).toContainText(/Studying · \d+\smin/)
  await expect(block.getByTestId('room-card-summary')).toHaveText('1 of 2 online · 1 studying')
  await expect(block).not.toContainText('Nobody online right now')

  await must(rpc(b!, 'pause_session', {}))
  await expect(line(block, b!.username)).toContainText(/Paused · \d+\smin/)
  await expect(block.getByTestId('room-card-summary')).toHaveText('1 of 2 online · 1 studying')

  await must(rpc(b!, 'end_session', {}))
  await expect(block).toContainText('Nobody online right now')
  await expect(block.getByTestId('room-card-summary')).toHaveText('1 of 2 online · 0 studying')

  // B opens the app: online through Presence.
  const pageB = await openAs(browser, baseOf(baseURL), b!, [roomId], '/rooms')
  await expect(line(block, b!.username)).toContainText('Online')
  await expect(block.getByTestId('room-card-summary')).toHaveText('2 of 2 online · 0 studying')
  expect(await noReload(page)).toBe(true)

  // The Rooms page card (Q4 (a)): every member, the viewer included, with status.
  await myRooms(page).getByRole('link', { name: 'All rooms' }).click()
  await expect(page).toHaveURL('/rooms')
  const card = page.getByRole('list', { name: 'Your rooms' }).getByRole('listitem').filter({ hasText: 'Live Owls' }).first()
  await expect(card.getByTestId('room-card-summary')).toHaveText('2 of 2 online · 0 studying')
  await expect(card).toContainText('2 of 10 members')
  await expect(line(card, `${a!.username} (you)`)).toContainText('Online')
  await expect(line(card, b!.username)).toContainText('Online')

  // B's own Rooms page shows A too, and B leaves the app: A's card says Offline, still live.
  await expect(pageB.getByTestId('room-card-summary')).toHaveText('2 of 2 online · 0 studying')
  await pageB.context().close()
  await expect(line(card, b!.username)).toContainText('Offline')
  await expect(card.getByTestId('room-card-summary')).toHaveText('1 of 2 online · 0 studying')
  expect(await noReload(page)).toBe(true)
})

test('Home orders rooms by activity, shows three, three lines each, and counts the rest', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000)
  const [a, b, c, d, e] = await createUsers(5, 'mo')
  // Four rooms of A. By name: Alpha, Beta, Gamma, Zeta. Zeta has four others studying.
  const zeta = await roomOf(a!, 'Zeta', [b!, c!, d!, e!])
  const alpha = await roomOf(a!, 'Alpha', [])
  const beta = await roomOf(a!, 'Beta', [])
  const gamma = await roomOf(a!, 'Gamma', [])
  for (const user of [b!, c!, d!, e!]) await start(user)

  const page = await openAs(browser, baseOf(baseURL), a!, [zeta, alpha, beta, gamma])
  const headings = myRooms(page).getByRole('heading', { level: 3 })
  await expect(headings).toHaveText(['Zeta', 'Alpha', 'Beta'])
  await expect(myRooms(page)).toContainText('+1 more room')

  const block = roomBlock(page, 'Zeta')
  await expect(block.getByTestId('room-card-summary')).toHaveText('1 of 5 online · 4 studying')
  await expect(block.getByText(/Studying · \d+\smin/)).toHaveCount(3)
  await expect(block).toContainText('+1 more')
  await expect(roomBlock(page, 'Alpha')).toContainText('Nobody online right now')
})

// S4 updated in task 063: other members joining or leaving reach the rooms list through the
// room channel. Both pages are open before B acts (a page opened later would refetch at load).
test('B joins and leaves: A sees it on Home and on the Rooms page without a reload', async ({ browser, baseURL }) => {
  test.setTimeout(120_000)
  const [a, b] = await createUsers(2, 'mj')
  const roomId = await roomOf(a!, 'Join Owls', [])
  const home = await openAs(browser, baseOf(baseURL), a!, [roomId])
  const rooms = await openAs(browser, baseOf(baseURL), a!, [roomId], '/rooms')
  const card = rooms.getByRole('list', { name: 'Your rooms' }).getByRole('listitem').filter({ hasText: 'Join Owls' }).first()
  await expect(roomBlock(home, 'Join Owls').getByTestId('room-card-summary')).toHaveText('1 of 1 online · 0 studying')
  await expect(card).toContainText('1 of 10 members')

  await must(rpc(b!, 'join_room', { p_token: await inviteToken(a!, roomId) }))
  await expect(roomBlock(home, 'Join Owls').getByTestId('room-card-summary')).toHaveText(/ of 2 online · 0 studying$/)
  await expect(card).toContainText('2 of 10 members')
  await expect(line(card, b!.username)).toBeVisible()

  await must(rpc(b!, 'leave_room', { p_room_id: roomId }))
  await expect(roomBlock(home, 'Join Owls').getByTestId('room-card-summary')).toHaveText('1 of 1 online · 0 studying')
  await expect(card).toContainText('1 of 10 members')
  await expect(line(card, b!.username)).toHaveCount(0)
  expect(await noReload(home)).toBe(true)
  expect(await noReload(rooms)).toBe(true)
})

test('Without rooms: Create room on Home opens the dialog and the new room', async ({ browser, baseURL }) => {
  const [a] = await createUsers(1, 'me')
  const page = await signedInPage(browser, baseOf(baseURL), a!)
  await page.goto('/')
  await expect(myRooms(page)).toContainText('You are not in a room yet.')
  await expect(myRooms(page)).toContainText('Friends can also send you an invite link to their room.')
  await myRooms(page).getByRole('button', { name: 'Create room' }).click()
  const dialog = page.getByRole('dialog', { name: 'Create a room' })
  await dialog.getByLabel('Room name').fill('Fresh Room')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fresh Room')
  await page.goto('/')
  await expect(roomBlock(page, 'Fresh Room')).toContainText('Nobody online right now')
  await expect(roomBlock(page, 'Fresh Room').getByTestId('room-card-summary')).toHaveText('1 of 1 online · 0 studying')
})
