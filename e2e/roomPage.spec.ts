import { inviteToken, must, rpc } from '../tests/integration/rpc.ts'
import { createUsers, type TestUser } from '../tests/localStack.ts'
import { sql } from './db.ts'
import { expect, test, type Page } from './fixtures.ts'
import { signedInPage } from './session.ts'

// P3-07 (task 057): the room page with two users (UI_UX.md §2.6). B acts through the API (the
// timer, chat set-up, removal) or in a second browser; A watches the page live. Each page waits
// for its private channels to join (user:<uid> for sessions, room:<id> for Presence and chat)
// before anything is changed, so a refetch at load cannot stand in for a Realtime event; a
// marker on window proves that no reload happened. Users are created with timezone UTC.

function baseOf(baseURL: string | undefined): string {
  if (!baseURL) throw new Error('no baseURL')
  return baseURL
}

/**
 * Resolves once the page's channel with this topic is ready: joined, and its Postgres Changes
 * subscription confirmed by Realtime's system message. The join reply alone can come before
 * the server streams changes (realtime-js documents this); an event in that gap is not
 * delivered, which made the first run on a cold dev server flaky (task 057).
 */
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

/** Every Realtime frame of a page, sent ('>') and received ('<'), from before it loads. */
const framesOf = new WeakMap<Page, string[]>()

function recordFrames(page: Page) {
  const frames: string[] = []
  framesOf.set(page, frames)
  page.on('websocket', (socket) => {
    const text = (payload: string | Buffer) => (typeof payload === 'string' ? payload : payload.toString())
    socket.on('framesent', ({ payload }) => frames.push(`> ${text(payload)}`))
    socket.on('framereceived', ({ payload }) => frames.push(`< ${text(payload)}`))
  })
}

/**
 * How the page's channel with this topic ended, if it did: the page left it (phx_leave), or
 * Realtime closed it after a new token (R5 (b), experiment E5 of task 053).
 */
function channelEnd(page: Page, topic: string): 'left' | 'closed by server' | null {
  const frames = (framesOf.get(page) ?? []).filter((f) => f.includes(`"realtime:${topic}"`))
  if (frames.some((f) => f.startsWith('>') && f.includes('phx_leave'))) return 'left'
  if (frames.some((f) => f.startsWith('<') && /phx_close|phx_error|"status":"error"/.test(f))) return 'closed by server'
  return null
}

/** Opens the room page signed in as `user`, once both channels have joined. */
async function openRoom(
  browser: import('@playwright/test').Browser,
  baseURL: string,
  user: TestUser,
  roomId: string,
  query = '',
) {
  const page = await signedInPage(browser, baseURL, user)
  recordFrames(page)
  const joined = Promise.all([channelJoined(page, `user:${user.id}`), channelJoined(page, `room:${roomId}`)])
  await page.goto(`/rooms/${roomId}${query}`)
  await joined
  await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true))
  return page
}

const noReload = (page: Page) => page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)

/** A room of A with B in it; both memberships moved 15 days back, so seeded study counts. */
async function roomOf(a: TestUser, b: TestUser, name: string): Promise<string> {
  const roomId = await must<string>(rpc(a, 'create_room', { p_name: name, p_member_limit: 10 }))
  await must(rpc(b, 'join_room', { p_token: await inviteToken(a, roomId) }))
  sql(`update public.room_memberships set joined_at = now() - interval '15 days' where room_id = '${roomId}';`)
  return roomId
}

/** A finished free session of `user` between two SQL timestamps. */
function finishedSession(user: TestUser, startedAt: string, endedAt: string) {
  sql(`with s as (
         insert into public.sessions (user_id, started_at, ended_at)
         values ('${user.id}', ${startedAt}, ${endedAt})
         returning id, user_id)
       insert into public.session_details (session_id, user_id, mode) select id, user_id, 'free' from s;`)
}

// Test users have the timezone UTC. Today's start as get_today gives it (P2-05 tests: a live
// session never starts before it, so the test does not depend on the time of day).
const TODAY_START = `((now() at time zone 'UTC')::date::timestamp at time zone 'UTC')`

/** Whole minutes in a "… · N min" status or a time value; -1 if none. */
const minutesIn = (text: string | null, prefix: string) =>
  Number(text?.match(new RegExp(`${prefix}(\\d+) min`))?.[1] ?? -1)

/** A chat message through the API, as `user`. */
async function sendAs(user: TestUser, roomId: string, body: string) {
  const { error } = await user.client.from('room_messages').insert({ room_id: roomId, body })
  expect(error).toBeNull()
}

const summary = (page: Page) => page.getByTestId('room-summary')

const memberItem = (page: Page, name: string) =>
  page.getByRole('region', { name: 'Members' }).getByRole('listitem').filter({ hasText: name })

test('B starts, pauses and ends a session: A sees it live, with the time card', async ({ browser, baseURL }) => {
  test.setTimeout(120_000)
  const [a, b] = await createUsers(2, 'e2e')
  const roomId = await roomOf(a, b, 'Live Owls')
  // Last week's Monday: B studied 40 minutes, A 10 minutes inside B's time: 50 minutes in
  // total, 10 together. A past week, so the time of day does not matter.
  const lastMonday = sql(`select (date_trunc('week', (now() at time zone 'UTC')::date) - interval '7 days')::date`)
  const at = (time: string) => `('${lastMonday} ${time}'::timestamp at time zone 'UTC')`
  finishedSession(b, at('10:00'), at('10:40'))
  finishedSession(a, at('10:20'), at('10:30'))

  const page = await openRoom(browser, baseOf(baseURL), a, roomId, `?view=week&from=${lastMonday}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Live Owls')
  await expect(memberItem(page, a.username)).toContainText('Online')
  await expect(memberItem(page, b.username)).toContainText('Offline')
  await expect(summary(page)).toHaveText('1 of 2 online · 0 studying')

  const time = page.getByRole('region', { name: 'Time in this room' })
  await expect(time.getByRole('group', { name: 'Range' })).toBeVisible()
  const value = (label: string) =>
    time.getByRole('term').filter({ hasText: label }).locator('xpath=following-sibling::dd[1]')
  await expect(value('Room total')).toHaveText('50 min')
  await expect(value('Studied together')).toHaveText('10 min')
  await expect(value(a.username)).toHaveText('10 min')
  await expect(value(b.username)).toHaveText('40 min')

  // This week (no reload): nothing yet.
  await time.getByRole('button', { name: 'This week' }).click()
  await expect(value('Room total')).toHaveText('0 min')
  await expect(value(b.username)).toHaveText('0 min')

  // B starts: A sees "Studying" without a reload; the summary is announced (first change).
  await must(rpc(b, 'start_session', { p_mode: 'free', p_course_id: null, p_task_id: null }))
  await expect(memberItem(page, b.username)).toContainText('Studying · 0 min', { timeout: 10_000 })
  await expect(summary(page)).toHaveText('1 of 2 online · 1 studying')
  await expect(page.getByTestId('live-summary')).toHaveText('1 of 2 online · 1 studying')
  // Studying sorts first (K4 groups), A (online) after.
  await expect(page.getByRole('region', { name: 'Members' }).getByRole('listitem').first()).toContainText(b.username)

  // About five minutes later, never before today's start (the running session is moved back;
  // an UPDATE event): the live part. The page redraws its clock every 30 s, so the minutes
  // shown lie between the elapsed time 35 s ago and now.
  sql(`update public.sessions set started_at = greatest(started_at - interval '330 seconds', ${TODAY_START})
       where user_id = '${b.id}' and ended_at is null;`)
  const elapsed = () =>
    Number(sql(`select extract(epoch from now() - started_at)::int from public.sessions
                where user_id = '${b.id}' and ended_at is null`))
  const low = Math.floor((elapsed() - 35) / 60)
  const status = () => memberItem(page, b.username).textContent()
  await expect.poll(async () => minutesIn(await status(), 'Studying · '), { timeout: 10_000 }).toBeGreaterThanOrEqual(low)
  expect(minutesIn(await status(), 'Studying · ')).toBeLessThanOrEqual(Math.floor((elapsed() + 5) / 60))
  // The time card adds the same live part (no finished study today, nothing shared).
  await expect
    .poll(async () => {
      const [shown, card, total] = await Promise.all([status(), value(b.username).textContent(), value('Room total').textContent()])
      return [minutesIn(card, ''), minutesIn(total, '')].map((m) => m === minutesIn(shown, 'Studying · '))
    })
    .toEqual([true, true])
  await expect(value('Studied together')).toHaveText('0 min')

  // B pauses: "Paused", never a word about the mode.
  await must(rpc(b, 'pause_session', {}))
  await expect(memberItem(page, b.username)).toContainText('Paused · ', { timeout: 10_000 })
  expect(minutesIn(await status(), 'Paused · ')).toBeGreaterThanOrEqual(low)
  await expect(summary(page)).toHaveText('1 of 2 online · 1 studying')

  // B ends: the status goes (the ending update arrives through the one-minute window), and
  // the session's minutes now come from SQL: its study seconds, rounded down.
  await must(rpc(b, 'resume_session', {}))
  await must(rpc(b, 'end_session', {}))
  await expect(memberItem(page, b.username)).toContainText('Offline', { timeout: 10_000 })
  await expect(memberItem(page, b.username)).not.toContainText('Studying')
  await expect(summary(page)).toHaveText('1 of 2 online · 0 studying')
  const studied = sql(`select floor((extract(epoch from s.ended_at - s.started_at)
         - coalesce((select sum(extract(epoch from p.ended_at - p.started_at)) from public.session_pauses p
                     where p.session_id = s.id), 0)) / 60)::int
       from public.sessions s where s.user_id = '${b.id}' and s.started_at >= ${TODAY_START}`)
  await expect(value(b.username)).toHaveText(`${studied} min`)
  await expect(value('Room total')).toHaveText(`${studied} min`)
  expect(await noReload(page)).toBe(true)
})

test('Presence: A sees B come online and go offline', async ({ browser, baseURL }) => {
  test.setTimeout(90_000)
  const [a, b] = await createUsers(2, 'e2e')
  const roomId = await roomOf(a, b, 'Presence Owls')
  const page = await openRoom(browser, baseOf(baseURL), a, roomId)
  await expect(memberItem(page, b.username)).toContainText('Offline')

  // B opens the app on Home: B's room channels are open on every page (Q1 (a)).
  const pageB = await signedInPage(browser, baseOf(baseURL), b)
  const bJoined = channelJoined(pageB, `room:${roomId}`)
  await pageB.goto('/')
  await bJoined
  await expect(memberItem(page, b.username)).toContainText('Online', { timeout: 10_000 })
  await expect(summary(page)).toHaveText('2 of 2 online · 0 studying')

  await pageB.context().close()
  await expect(memberItem(page, b.username)).toContainText('Offline', { timeout: 20_000 })
  expect(await noReload(page)).toBe(true)
})

test('chat: Enter sends, Shift+Enter adds a line, others are announced, the limit', async ({ browser, baseURL }) => {
  test.setTimeout(120_000)
  const [a, b] = await createUsers(2, 'e2e')
  const roomId = await roomOf(a, b, 'Chat Owls')
  const pageA = await openRoom(browser, baseOf(baseURL), a, roomId)
  const pageB = await openRoom(browser, baseOf(baseURL), b, roomId)

  const logA = pageA.getByRole('log', { name: 'Room chat' })
  const logB = pageB.getByRole('log', { name: 'Room chat' })
  await expect(logA).toContainText('Say hello to the room.')

  const field = pageB.getByRole('textbox', { name: 'Message' })
  await expect(field).toHaveAccessibleDescription(/0\/500/)
  await field.fill('line 1')
  await field.press('Shift+Enter')
  await field.pressSequentially('line 2')
  await expect(pageB.getByText('13/500')).toBeVisible()
  await field.press('Enter')

  // B's own message: "You", not announced; focus stays in the field, which is emptied.
  const ownB = logB.getByRole('listitem').filter({ hasText: 'line 1' })
  await expect(ownB).toContainText('You')
  await expect(ownB).toContainText('line 1\nline 2')
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('')
  await expect(pageB.getByTestId('chat-announcer')).toHaveText('')

  // A gets it live, under B's name, and the announcer speaks it.
  const atA = logA.getByRole('listitem').filter({ hasText: 'line 1' })
  await expect(atA).toContainText(b.username, { timeout: 10_000 })
  await expect(pageA.getByTestId('chat-announcer')).toHaveText(`${b.username}: line 1\nline 2`)
  await expect(logA.getByRole('listitem').first()).toHaveText(/Today/)

  // Over 500 characters: an inline error, Send disabled; nothing is sent by Enter.
  await field.fill('x'.repeat(501))
  await expect(pageB.getByRole('alert')).toHaveText('A message has at most 500 characters.')
  await expect(pageB.getByRole('button', { name: 'Send' })).toBeDisabled()
  await field.press('Enter')
  await expect(field).toHaveValue('x'.repeat(501))
  // Exactly 500 goes, with the Send button.
  await field.fill('y'.repeat(500))
  await pageB.getByRole('button', { name: 'Send' }).click()
  await expect(logA.getByText('y'.repeat(500))).toBeVisible({ timeout: 10_000 })
  expect(await noReload(pageA)).toBe(true)
})

test('chat history: the latest 50, Load older, and "New messages" when scrolled up', async ({ browser, baseURL }) => {
  test.setTimeout(90_000)
  const [a, b] = await createUsers(2, 'e2e')
  const roomId = await roomOf(a, b, 'History Owls')
  // 60 old messages from B, one a minute; created_at is set by the trigger, so moved after.
  sql(`insert into public.room_messages (room_id, user_id, body)
       select '${roomId}', '${b.id}', 'old ' || n from generate_series(1, 60) as n;
       update public.room_messages m set created_at = now() - make_interval(mins => 100 - split_part(body, ' ', 2)::int)
       where room_id = '${roomId}';`)
  const page = await openRoom(browser, baseOf(baseURL), a, roomId)
  const log = page.getByRole('log', { name: 'Room chat' })
  const messages = log.getByRole('listitem').filter({ hasText: /^.*old \d+$/ })

  await expect(messages).toHaveCount(50)
  await expect(messages.last()).toContainText('old 60')
  await expect(messages.first()).toContainText('old 11')
  await log.getByRole('button', { name: 'Load older' }).click()
  await expect(messages).toHaveCount(60)
  await expect(messages.first()).toContainText('old 1')
  await expect(log.getByRole('button', { name: 'Load older' })).toHaveCount(0)
  // Loading older ones is not announced.
  await expect(page.getByTestId('chat-announcer')).toHaveText('')

  // Scrolled up: a new message does not move the view; the button appears and goes back down.
  await log.evaluate((el) => (el.scrollTop = 0))
  await sendAs(b, roomId, 'fresh one')
  const button = page.getByRole('button', { name: '↓ New messages' })
  await expect(button).toBeVisible({ timeout: 10_000 })
  expect(await log.evaluate((el) => el.scrollTop)).toBe(0)
  await expect(page.getByTestId('chat-announcer')).toHaveText(`${b.username}: fresh one`)
  await button.click()
  await expect(button).toHaveCount(0)
  expect(await log.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(24)
})

test('a removed member: the page says so, the room channel closes; their messages become "Former member"', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000)
  const [a, b] = await createUsers(2, 'e2e')
  const roomId = await roomOf(a, b, 'Strict Owls')
  // A second room they still share: B's profile stays readable to A (Q3 (a)).
  await roomOf(a, b, 'Other Owls')
  await sendAs(b, roomId, 'bye all')

  const pageA = await openRoom(browser, baseOf(baseURL), a, roomId)
  const pageB = await openRoom(browser, baseOf(baseURL), b, roomId)
  const logA = pageA.getByRole('log', { name: 'Room chat' })
  await expect(logA.getByRole('listitem').filter({ hasText: 'bye all' })).toContainText(b.username)

  expect(channelEnd(pageB, `room:${roomId}`)).toBeNull()
  await must(rpc(a, 'remove_member', { p_room_id: roomId, p_user_id: b.id }))

  // B: one alert, focus on the heading, the room's channel ends.
  await expect(pageB.getByRole('alert')).toHaveText('You are no longer a member of this room, or it no longer exists.', {
    timeout: 10_000,
  })
  await expect(pageB.getByRole('heading', { level: 1 })).toBeFocused()
  await expect.poll(() => channelEnd(pageB, `room:${roomId}`)).not.toBeNull()
  console.log(`B's room channel: ${channelEnd(pageB, `room:${roomId}`)}`)
  // Nothing of the room arrives after (a chat message from A).
  const count = (framesOf.get(pageB) ?? []).length
  await sendAs(a, roomId, 'after removal')
  await expect(logA.getByText('after removal')).toBeVisible({ timeout: 10_000 })
  const later = (framesOf.get(pageB) ?? []).slice(count).filter((f) => f.startsWith('<') && f.includes('after removal'))
  expect(later).toEqual([])
  expect(await noReload(pageB)).toBe(true)

  // A's page learns of the removal live, without a reload (the removal went through the API,
  // not A's page): the closed row stays readable to members for 1 minute (ADR-0041, task 058),
  // so the room channel delivers its UPDATE. Until task 058 this needed a reload (task 057).
  await expect(memberItem(pageA, b.username)).toHaveCount(0, { timeout: 10_000 })
  await expect(summary(pageA)).toHaveText('1 of 1 online · 0 studying')
  await expect(logA.getByRole('listitem').filter({ hasText: 'bye all' })).toContainText('Former member')
  await expect(logA.getByRole('listitem').filter({ hasText: 'bye all' })).not.toContainText(b.username)
  expect(await noReload(pageA)).toBe(true)
})
