import { inviteToken, must, rpc } from '../tests/integration/rpc.ts'
import { createUsers } from '../tests/localStack.ts'
import { sql } from './db.ts'
import { expect, test } from './fixtures.ts'
import { pendingInviteOf, signedInPage } from './session.ts'

// Sign-out and a new user in the same tab (task 056). Query keys do not carry the user, so
// without clearing the cache B would first see A's cached data until the refetch. A watcher
// in the page records every DOM change, so even one rendered frame with A's room, A's
// session (its course in the timer) or A's statistics is caught. B moves through the app
// with its own links only: a page load would empty the cache and prove nothing.

test("after A signs out, B in the same tab never sees A's data", async ({ browser, baseURL }) => {
  test.setTimeout(120_000)
  const [a, b] = await createUsers(2, 'e2e')
  const course = `Secret ${a.username}`
  const room = `A Only ${a.username}`.slice(0, 50)

  // A: a room, a finished 67-minute session and a running one, both with A's course.
  await must(rpc(a, 'create_room', { p_name: room, p_member_limit: 10 }))
  const inserted = await a.client.from('courses').insert({ user_id: a.id, name: course }).select('id').single()
  expect(inserted.error).toBeNull()
  const courseId = (inserted.data as { id: string }).id
  sql(`insert into public.sessions (user_id, started_at, ended_at)
       values ('${a.id}', now() - interval '80 minutes', now() - interval '13 minutes');
       insert into public.session_details (session_id, user_id, mode, course_id)
       select id, user_id, 'free', '${courseId}' from public.sessions where user_id = '${a.id}';`)
  await must(rpc(a, 'start_session', { p_mode: 'free', p_course_id: courseId, p_task_id: null }))
  // B: a room A is not in, for the pending invite.
  const bRoom = await must<string>(rpc(b, 'create_room', { p_name: 'B Room', p_member_limit: 10 }))

  const page = await signedInPage(browser, baseURL!, a)
  await page.addInitScript(() => {
    const w = window as unknown as { __watch?: string[]; __leaks: string[] }
    w.__leaks = []
    new MutationObserver(() => {
      const text = document.body?.textContent ?? ''
      for (const marker of w.__watch ?? []) if (text.includes(marker)) w.__leaks.push(marker)
    }).observe(document, { childList: true, subtree: true, characterData: true })
  })
  const menu = page.getByRole('navigation', { name: 'Main menu' })

  // A's channel is left on sign-out.
  const left = new Promise<void>((resolve) => {
    page.on('websocket', (socket) =>
      socket.on('framesent', ({ payload }) => {
        const text = typeof payload === 'string' ? payload : payload.toString()
        if (text.includes(`realtime:user:${a.id}`) && text.includes('phx_leave')) resolve()
      }),
    )
  })

  // The preconditions: A's data is in the cache (Home, Rooms, Statistics).
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Hello, ${a.username}!`)
  await expect(page.getByRole('region', { name: 'Study session' })).toContainText(course)
  await menu.getByRole('link', { name: 'Rooms' }).click()
  await expect(page.getByRole('link', { name: room })).toBeVisible()
  await menu.getByRole('link', { name: 'Statistics' }).click()
  await expect(page.getByText(course).first()).toBeVisible()

  // A pending invite in this tab (A opened B's link and did not answer yet).
  await page.goto(`/invite/${await inviteToken(b, bRoom)}`)
  await expect(page.getByText('Join the B Room room?')).toBeVisible()
  expect(await pendingInviteOf(page)).not.toBeNull()
  // Back through the app's links, so A's rooms, statistics and session are cached again.
  for (const link of ['Rooms', 'Statistics', 'Home']) await menu.getByRole('link', { name: link }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Hello, ${a.username}!`)
  await expect(page.getByRole('region', { name: 'Study session' })).toContainText(course)

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/sign-in$/)
  await left
  expect(await pendingInviteOf(page)).toBeNull()

  // From here on, nothing of A may appear.
  await page.evaluate((markers) => {
    ;(window as unknown as { __watch: string[] }).__watch = markers
  }, [a.username, room, course])

  await page.getByLabel('Email').fill(b.email)
  await page.getByLabel('Password').fill(b.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Hello, ${b.username}!`)
  await expect(page.getByRole('region', { name: 'Study session' }).getByRole('button', { name: 'Start' })).toBeVisible()
  await menu.getByRole('link', { name: 'Rooms' }).click()
  await expect(page.getByRole('link', { name: 'B Room' })).toBeVisible()
  await menu.getByRole('link', { name: 'Statistics' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Statistics')
  await page.waitForTimeout(1500) // let any refetch settle
  await menu.getByRole('link', { name: 'Home' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Hello, ${b.username}!`)

  expect(await page.evaluate(() => (window as unknown as { __leaks: string[] }).__leaks)).toEqual([])
})

// Task 057 (Q8): room channels on sign-out. A is in two rooms and on one room's page; both
// room channels and the user channel are left, and B, in the room, sees A go offline. The
// layout closes them (data/realtime/roomChannels.ts); supabase.removeAllChannels() in
// app/auth.tsx is the backstop (task 056).
test('signing out leaves every room channel; roommates see the user go offline', async ({ browser, baseURL }) => {
  test.setTimeout(90_000)
  const [a, b] = await createUsers(2, 'e2e')
  const roomId = await must<string>(rpc(a, 'create_room', { p_name: 'Leave Owls', p_member_limit: 10 }))
  const other = await must<string>(rpc(a, 'create_room', { p_name: 'Other Owls', p_member_limit: 10 }))
  await must(rpc(b, 'join_room', { p_token: await inviteToken(a, roomId) }))

  const topics = [`room:${roomId}`, `room:${other}`, `user:${a.id}`]
  const sent: string[] = []
  const page = await signedInPage(browser, baseURL!, a)
  const joined = new Set<string>()
  page.on('websocket', (socket) => {
    socket.on('framesent', ({ payload }) => sent.push(typeof payload === 'string' ? payload : payload.toString()))
    socket.on('framereceived', ({ payload }) => {
      const text = typeof payload === 'string' ? payload : payload.toString()
      for (const topic of topics) if (text.includes(`"realtime:${topic}"`) && text.includes('phx_reply')) joined.add(topic)
    })
  })
  await page.goto(`/rooms/${roomId}`)
  await expect.poll(() => joined.size, { timeout: 15_000 }).toBe(3)

  const pageB = await signedInPage(browser, baseURL!, b)
  await pageB.goto(`/rooms/${roomId}`)
  const aOnB = pageB.getByRole('region', { name: 'Members' }).getByRole('listitem').filter({ hasText: a.username })
  await expect(aOnB).toContainText('Online', { timeout: 15_000 })

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/sign-in$/)
  for (const topic of topics) {
    await expect
      .poll(() => sent.some((f) => f.includes(`"realtime:${topic}"`) && f.includes('phx_leave')), { message: topic })
      .toBe(true)
  }
  await expect(aOnB).toContainText('Offline', { timeout: 15_000 })
})
