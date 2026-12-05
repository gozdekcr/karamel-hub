import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'
import { sql } from './db.ts'

// P2-05: the Home cards (UI_UX.md §2.2, task 038-v2). Rows are written directly into the
// local database (e2e/db.ts). Past sessions sit on the days before today; a running session
// started up to 26 minutes ago (never before today's midnight) gives today's live part.

test.use({ locale: 'en-US', timezoneId: 'Europe/Istanbul' })

const TZ = 'Europe/Istanbul'

async function signUp(page: Page): Promise<string> {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const email = `e2e-${id}@example.com`
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('e2e-pass-123')
  await page.getByLabel('Username').fill(`e2e_${id}`.slice(0, 20))
  await expect(page.getByText('This username is available')).toBeVisible()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL('/')
  return email
}

test('home: goal rings, streak ring and badge, today\'s tasks, study calendar', async ({ page }) => {
  const email = await signUp(page)
  const user = `(select id from auth.users where email = '${email}')`
  const card = (name: string) => page.getByRole('region', { name, exact: true })
  const badge = page.getByTestId('streak-badge')
  const goals = card('Goals')
  const tasks = card("Today's tasks")
  const calendar = page.getByRole('grid')

  // Empty state: no goals (links to Settings), an encouraging badge, no tasks, empty calendar.
  await expect(badge).toHaveText(/^\s*Study 25 min today to start a streak\s*$/)
  await expect(goals.locator('[data-goal="daily"]')).toContainText('No goal')
  await expect(goals.getByRole('link', { name: 'Set a goal in Settings' })).toHaveCount(2)
  await expect(goals.locator('[data-goal="daily"] svg')).toHaveCount(0) // a link instead of a ring
  await expect(goals.locator('[data-goal="streak"]')).toContainText('0 days · today 0/25 min')
  await expect(tasks).toContainText('No tasks for today.')
  await expect(tasks.getByRole('link', { name: 'Go to Courses and tasks' })).toBeVisible()
  await expect(page.getByText('Your study days will appear here.')).toBeVisible()
  // My rooms came in Phase 3 (P3-09, task 062): empty, with Create room. K5: no cards of later
  // phases.
  const myRooms = page.getByRole('region', { name: 'My rooms' })
  await expect(myRooms).toContainText('You are not in a room yet.')
  await expect(myRooms.getByRole('button', { name: 'Create room' })).toBeVisible()
  await expect(myRooms.getByRole('link', { name: 'All rooms' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Achievements' })).toHaveCount(0)

  // Seed: goals, courses (one archived), tasks, sessions on the four days before today
  // (45, 90, 150, 10 min: dots 2, 3, 4, 1; the streak is 3), and a running session.
  const today = sql(`select (now() at time zone '${TZ}')::date`)
  sql(`
    update public.user_settings set daily_goal_minutes = 60, weekly_goal_minutes = 300 where user_id = ${user};
    insert into public.courses (user_id, name) values (${user}, 'Calculus');
    insert into public.courses (user_id, name, archived_at) values (${user}, 'Physics', now());
    insert into public.tasks (user_id, course_id, title, created_at)
      select ${user}, id, 'Open calculus task', now() - interval '3 days' from public.courses where user_id = ${user} and name = 'Calculus';
    insert into public.tasks (user_id, course_id, title, created_at) values (${user}, null, 'Free task', now() - interval '2 days');
    insert into public.tasks (user_id, course_id, title)
      select ${user}, id, 'Archived course task' from public.courses where user_id = ${user} and name = 'Physics';
    insert into public.tasks (user_id, course_id, title, done_at) values (${user}, null, 'Done today', now());
    insert into public.tasks (user_id, course_id, title, done_at)
      values (${user}, null, 'Done yesterday', ('${today}'::timestamp at time zone '${TZ}') - interval '1 hour');
  `)
  const pastDays: [number, number, number][] = [
    [1, 45, 2],
    [2, 90, 3],
    [3, 150, 4],
    [4, 10, 1],
  ]
  for (const [back, minutes] of pastDays) {
    sql(`
      with s as (
        insert into public.sessions (user_id, started_at, ended_at)
        select ${user}, ts, ts + make_interval(mins => ${minutes})
        from (select (('${today}'::date - ${back})::timestamp + time '09:00') at time zone '${TZ}' as ts) x
        returning id, user_id
      )
      insert into public.session_details (session_id, user_id, mode) select id, user_id, 'free' from s;`)
  }
  const todayStart = `('${today}'::timestamp at time zone '${TZ}')`
  sql(`
    with s as (
      insert into public.sessions (user_id, started_at)
      values (${user}, greatest(now() - interval '26 minutes', ${todayStart}))
      returning id, user_id
    )
    insert into public.session_details (session_id, user_id, mode) select id, user_id, 'free' from s;`)
  const liveMinutes = Number(
    sql(`select floor(extract(epoch from now() - greatest(now() - interval '26 minutes', ${todayStart})) / 60)`),
  )
  await page.reload()

  // Rings: daily and weekly as text; the streak ring counts today live (✓ after 25 min).
  await expect(goals.locator('[data-goal="daily"]')).toContainText(/\d+ min \/ 1 h|1 h \d* ?(min )?\/ 1 h/)
  await expect(goals.locator('[data-goal="weekly"]')).toContainText('/ 5 h')
  // The weekly ring = this week's finished minutes + today's live part (±1 min of rounding).
  const weekFinished = pastDays
    .filter(([back]) => sql(`select ('${today}'::date - ${back}) >= date_trunc('week', '${today}'::date)::date`) === 't')
    .reduce((sum, [, minutes]) => sum + minutes, 0)
  const weekly = Number(await goals.locator('[data-goal="weekly"]').getAttribute('data-minutes'))
  expect(weekly).toBeGreaterThanOrEqual(weekFinished + liveMinutes)
  expect(weekly).toBeLessThanOrEqual(weekFinished + liveMinutes + 1)
  await expect(badge).toContainText('3-day streak')
  await expect(badge).toContainText('longest 3 days')
  const streakRow = goals.locator('[data-goal="streak"]')
  if (liveMinutes >= 25) {
    await expect(streakRow).toContainText('3 days · today counts ✓')
    await expect(streakRow.locator('svg text')).toHaveText('✓')
  } else {
    await expect(streakRow).toContainText(`3 days · today ${liveMinutes}/25 min`)
  }

  // Today's tasks: open ones first, done today checked; archived course and done yesterday hidden.
  const rows = tasks.getByRole('listitem')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0)).toContainText('Open calculus task')
  await expect(rows.nth(0)).toContainText('Calculus')
  await expect(rows.nth(1)).toContainText('Free task')
  await expect(rows.nth(2).getByRole('checkbox', { name: 'Done today' })).toBeChecked()
  await expect(tasks).not.toContainText('Archived course task')
  await expect(tasks).not.toContainText('Done yesterday')
  // Marking a task done here; it stays on the card as done today.
  // Wait for the write itself before the reload, or the reload could cancel it.
  const saved = page.waitForResponse((r) => r.url().includes('/rest/v1/tasks') && r.request().method() === 'PATCH')
  await tasks.getByRole('checkbox', { name: /Free task/ }).click()
  await expect(tasks.getByRole('checkbox', { name: /Free task/ })).toBeChecked()
  expect((await saved).ok()).toBe(true)
  await page.reload()
  await expect(tasks.getByRole('checkbox', { name: /Free task/ })).toBeChecked()

  // Calendar: today framed (aria-current), dots per tone for the past days in this month.
  const todayCell = calendar.locator(`[data-day="${today}"]`)
  await expect(todayCell).toHaveAttribute('aria-current', 'date')
  await expect(todayCell).toHaveAttribute('aria-label', /\(today\)$/)
  for (const [back, minutes, dots] of pastDays) {
    const day = sql(`select ('${today}'::date - ${back})::date`)
    if (day.slice(0, 7) !== today.slice(0, 7)) continue
    const cell = calendar.locator(`[data-day="${day}"]`)
    await expect(cell).toHaveAttribute('data-dots', String(dots))
    await expect(cell).toHaveAttribute('data-minutes', String(minutes))
  }
  await expect(page.getByText('Your study days will appear here.')).toHaveCount(0)
  // One Tab stop; the arrow keys move; the label shows as a tooltip on focus.
  await expect(calendar.locator('[tabindex="0"]')).toHaveCount(1)
  await todayCell.focus()
  await page.keyboard.press('Home')
  const first = `${today.slice(0, 7)}-01`
  await expect(calendar.locator(`[data-day="${first}"]`)).toBeFocused()
  await expect(calendar.locator(`[data-day="${first}"] [class*="tooltip"]`)).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(calendar.locator(`[data-day="${sql(`select ('${first}'::date + 1)::date`)}"]`)).toBeFocused()
  await expect(calendar.locator('[tabindex="0"]')).toHaveCount(1)
  // The heading opens the month in Statistics.
  await page.getByRole('link', { name: /: open in Statistics$/ }).click()
  await expect(page).toHaveURL('/statistics?view=month')
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Home' }).click()

  // "+N more tasks" beyond six: 6 open + 2 done today = 8, so the two done ones are left out.
  sql(`insert into public.tasks (user_id, title) select ${user}, 'Extra ' || n from generate_series(1, 5) n;`)
  await page.reload()
  await expect(rows).toHaveCount(6)
  await expect(tasks.getByRole('link', { name: '+2 more tasks' })).toHaveAttribute('href', '/courses')

  // Ending the session refreshes the streak: with today counted it becomes 4.
  if (liveMinutes >= 25) {
    await page.getByRole('button', { name: 'Stop' }).click()
    await expect(badge).toContainText('4-day streak')
    await expect(badge).toContainText('longest 4 days')
  }
})

test('home and statistics fetch the new day at midnight', async ({ page }) => {
  await signUp(page)
  // A fake browser clock that keeps running; the clock offset is measured against it, so
  // the app's "server now" is still the real time.
  await page.clock.install()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Goals', exact: true })).toContainText('Daily goal')

  const untilMidnight = Number(
    sql(`select ceil(extract(epoch from ((now() at time zone '${TZ}')::date + 1)::timestamp at time zone '${TZ}' - now()) * 1000)`),
  )
  const rpc = (name: string) => (r: { url(): string }) => r.url().includes(`/rpc/${name}`)
  let todayCalls = 0
  page.on('request', (r) => {
    if (rpc('get_today')(r)) todayCalls += 1
  })

  // Jump past midnight: get_today, the day values, the streak and server_time() are fetched.
  const refetch = Promise.all([
    page.waitForRequest(rpc('get_today')),
    page.waitForRequest(rpc('get_daily_minutes')),
    page.waitForRequest(rpc('get_streak')),
    page.waitForRequest(rpc('server_time')),
  ])
  await page.clock.fastForward(untilMidnight + 2_000)
  await refetch
  // With the offset measured again, "now" is real: the next check is hours away, no loop.
  await page.waitForTimeout(500)
  const after = todayCalls
  await page.clock.runFor(30_000)
  await page.waitForTimeout(500)
  expect(todayCalls).toBe(after)

  // The same on Statistics.
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Statistics' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Statistics')
  await expect(page.getByRole('region', { name: 'Total', exact: true })).toBeVisible()
  const statsUntilMidnight = Number(
    sql(`select ceil(extract(epoch from ((now() at time zone '${TZ}')::date + 1)::timestamp at time zone '${TZ}' - now()) * 1000)`),
  )
  const statsRefetch = Promise.all([
    page.waitForRequest(rpc('get_today')),
    page.waitForRequest(rpc('get_daily_minutes')),
    page.waitForRequest(rpc('server_time')),
  ])
  await page.clock.fastForward(statsUntilMidnight + 2_000)
  await statsRefetch
})
