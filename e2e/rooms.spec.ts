import { createUsers } from '../tests/localStack.ts'
import { moveUserTimeBack } from './db.ts'
import { expect, test } from './fixtures.ts'

// Two users in one room (P3-02, task 050), before the rooms UI exists (P3-06): the room is
// made through the API. B has a running session that A's database role can read (K17), yet
// A's own timer, greeting and first-session line show only A's data (tasks 048, 049: every
// read of own data filters by user_id). Users come from the local Auth admin API (K13).

test("a roommate's running session never shows in the user's own timer", async ({ page }) => {
  test.setTimeout(90_000)
  const [a, b] = await createUsers(2, 'e2e')

  const room = await a.client.rpc('create_room', { p_name: 'E2E Pair', p_member_limit: 2 })
  expect(room.error).toBeNull()
  const token = await a.client.from('rooms').select('invite_token').eq('id', room.data as string).single()
  expect(token.error).toBeNull()
  const joined = await b.client.rpc('join_room', { p_token: (token.data as { invite_token: string }).invite_token })
  expect(joined.error).toBeNull()

  // B studies, started two hours ago.
  const started = await b.client.rpc('start_session', { p_mode: 'free', p_course_id: null, p_task_id: null })
  expect(started.error).toBeNull()
  moveUserTimeBack(b.email, 2 * 60 * 60)

  // The precondition: A's role can read B's running session (so an unfiltered read would show it).
  const visible = await a.client.from('sessions').select('user_id').is('ended_at', null)
  expect((visible.data as { user_id: string }[]).map((row) => row.user_id)).toContain(b.id)

  // A signs in in the browser.
  await page.goto('/sign-in')
  await page.getByLabel('Email').fill(a.email)
  await page.getByLabel('Password').fill(a.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL('/')

  const card = page.getByRole('region', { name: 'Study session' })
  const strip = page.getByRole('region', { name: 'Current session' })
  const timer = card.getByRole('timer')

  // A's own data only: A's greeting, no running session, never had a session.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Hello, ${a.username}!`)
  await expect(strip).toHaveCount(0)
  await expect(timer).toHaveText('25:00')
  await expect(card.getByText('Ready for your first session?')).toBeVisible()

  // A starts a free session: the timer counts from zero, not from B's two hours.
  await card.getByRole('group', { name: 'Timer mode' }).getByRole('button', { name: 'Free' }).click()
  await card.getByRole('button', { name: 'Start' }).click()
  await expect(card.getByText('Studying', { exact: true })).toBeVisible()
  await expect(timer).toHaveText(/^0:0\d$/)

  // After a reload the active session read again is A's own.
  await page.reload()
  await expect(card.getByText('Studying', { exact: true })).toBeVisible()
  await expect(timer).toHaveText(/^0:0\d$/)
})
