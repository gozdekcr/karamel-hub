import { expect, test } from './fixtures.ts'
import { sql } from './db.ts'

// P2-04: the Statistics screen (UI_UX.md §2.4, task 037-v2 D1–D11). One sign-up per run
// (local Auth rate limit, see auth.spec.ts). Sessions are written directly into the local
// database (e2e/db.ts): last week's sessions are fixed, and a running session started up to
// 30 minutes ago (never before today's midnight) gives today's live part.

test.use({ locale: 'en-US', timezoneId: 'Europe/Istanbul' })

const TZ = 'Europe/Istanbul'

test('statistics: empty state, ranges in the URL, tiles, chart and table, courses, live part', async ({ page }) => {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const email = `e2e-${id}@example.com`
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('e2e-pass-123')
  await page.getByLabel('Username').fill(`e2e_${id}`.slice(0, 20))
  await expect(page.getByText('This username is available')).toBeVisible()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL('/')

  const menu = page.getByRole('navigation', { name: 'Main menu' })
  await menu.getByRole('link', { name: 'Statistics' }).click()
  await expect(page).toHaveURL('/statistics')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Statistics')

  // Empty state (no session ever, D7): zeros, the invitation, no goals.
  const tile = (name: string) => page.getByRole('region', { name, exact: true })
  await expect(tile('Total')).toContainText('0 min')
  await expect(tile('Daily goal')).toContainText('No goal')
  await expect(tile('Daily goal').getByRole('link', { name: 'Set a goal in Settings' })).toBeVisible()
  await expect(page.getByText('Start your first session')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Go to Home' })).toBeVisible()
  const courses = page.getByRole('region', { name: 'Per course' })
  await expect(courses).toContainText('Your courses will appear here.')
  await expect(page.getByRole('button', { name: 'Next week' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'This week' })).toHaveCount(0)
  // Seed: goals, two courses (one archived), last week's sessions and a running session.
  const user = `(select id from auth.users where email = '${email}')`
  const today = sql(`select (now() at time zone '${TZ}')::date`)
  const lastMonday = sql(`select (date_trunc('week', (now() at time zone '${TZ}')::date) - interval '7 days')::date`)
  sql(`
    update public.user_settings set daily_goal_minutes = 60, weekly_goal_minutes = 300 where user_id = ${user};
    insert into public.courses (user_id, name) values (${user}, 'Calculus');
    insert into public.courses (user_id, name, archived_at) values (${user}, 'Physics', now());
  `)
  const session = (startDay: string, time: string, minutes: number, course: string | null, running = false) => `
    with s as (
      insert into public.sessions (user_id, started_at, ended_at)
      select ${user}, ts, ${running ? 'null' : `ts + make_interval(mins => ${minutes})`}
      from (select ${startDay === 'now' ? time : `('${startDay} ${time}'::timestamp at time zone '${TZ}')`} as ts) x
      returning id, user_id
    )
    insert into public.session_details (session_id, user_id, mode, course_id)
    select s.id, s.user_id, 'free', ${course ? `(select id from public.courses where user_id = ${user} and name = '${course}')` : 'null'}
    from s;`
  const addDays = (day: string, n: number) => sql(`select ('${day}'::date + ${n})::date`)
  sql(session(lastMonday, '10:00', 90, 'Calculus'))
  sql(session(addDays(lastMonday, 1), '10:00', 30, 'Physics'))
  sql(session(addDays(lastMonday, 2), '10:00', 45, null))
  // Running since 30 minutes ago, or since midnight if today is younger than that.
  const todayStart = `('${today}'::timestamp at time zone '${TZ}')`
  sql(session('now', `greatest(now() - interval '30 minutes', ${todayStart})`, 0, 'Calculus', true))
  const liveMinutes = Number(
    sql(`select floor(extract(epoch from now() - greatest(now() - interval '30 minutes', ${todayStart})) / 60)`),
  )

  // This week: today's bar includes the running session's live part (D5).
  await page.reload()
  const todayBar = page.locator(`svg g[data-day="${today}"]`)
  const shownToday = Number(await todayBar.getAttribute('data-minutes'))
  expect(shownToday).toBeGreaterThanOrEqual(liveMinutes)
  expect(shownToday).toBeLessThanOrEqual(liveMinutes + 1)
  if (liveMinutes >= 1) await expect(courses).toContainText('Calculus')
  // The weekly tile's second line in the current week: the time left (task 037-v5).
  await expect(tile('Weekly goal')).toContainText(/h \d+ min left|min left|h left/)
  // The y axis starts at a plain "0".
  await expect(page.locator('svg text').filter({ hasText: /^0$/ })).toHaveCount(1)
  await expect(page.getByText('Start your first session')).toHaveCount(0)

  // Last week, through the URL (D1).
  await page.getByRole('button', { name: 'Previous week' }).click()
  await expect(page).toHaveURL(`/statistics?view=week&from=${lastMonday}`)
  await expect(page.getByRole('button', { name: 'This week' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next week' })).toBeEnabled()
  await expect(tile('Total')).toContainText('2 h 45 min')
  await expect(tile('Daily average')).toContainText('23 min') // 165 ÷ 7 (D9: a past week)
  await expect(tile('Daily goal')).toContainText('met on 1 of 7 days')
  await expect(tile('Weekly goal')).toContainText('2 h 45 min / 5 h')
  await expect(tile('Weekly goal')).toContainText('not met') // a past week below the goal

  // Per course: largest first, archived labelled, "No course" last although larger (D2–D4).
  const rows = courses.getByRole('listitem')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0)).toHaveText(/^Calculus\s*1 h 30 min$/)
  await expect(rows.nth(1)).toHaveText(/^Physics \(archived\)\s*30 min$/)
  await expect(rows.nth(2)).toHaveText(/^No course\s*45 min$/)

  // The chart: seven days, a ✓ under the day that met the goal, then the same as a table.
  await expect(page.locator('svg g[data-day]')).toHaveCount(7)
  await expect(page.locator(`svg g[data-day="${lastMonday}"]`)).toContainText('✓')
  const chart = page.getByRole('region', { name: 'Study time per day' })
  const toggle = chart.getByRole('button', { name: 'Show as table' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  const table = chart.getByRole('table')
  await expect(table).toBeVisible()
  await expect(chart.getByRole('button', { name: 'Show as chart' })).toHaveAttribute('aria-expanded', 'true')
  await expect(table.getByRole('row')).toHaveCount(8)
  await expect(table.getByRole('row').nth(1)).toContainText('1 h 30 min')
  await expect(table.getByRole('row').nth(1)).toContainText('Yes')
  await expect(table.getByRole('row').nth(2)).toContainText('30 min')
  await expect(table.getByRole('row').nth(2)).toContainText('No')
  await chart.getByRole('button', { name: 'Show as chart' }).click()

  // A reload keeps the range.
  await page.reload()
  await expect(page).toHaveURL(`/statistics?view=week&from=${lastMonday}`)
  await expect(tile('Total')).toContainText('2 h 45 min')

  // Back to this week; then the month view.
  await page.getByRole('button', { name: 'This week' }).click()
  await expect(page).toHaveURL('/statistics?view=week')
  await expect(page.getByRole('button', { name: 'Next week' })).toBeDisabled()
  await page.getByRole('button', { name: 'Month', exact: true }).click()
  await expect(page).toHaveURL('/statistics?view=month')
  await expect(page.getByRole('button', { name: 'Month', exact: true })).toHaveAttribute('aria-pressed', 'true')
  const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${today}T00:00:00Z`),
  )
  await expect(page.getByText(monthName, { exact: true })).toBeVisible()
  const daysInMonth = Number(sql(`select extract(day from (date_trunc('month', '${today}'::date) + interval '1 month - 1 day'))`))
  await expect(page.locator('svg g[data-day]')).toHaveCount(daysInMonth)
  await expect(tile('Weekly goal')).toContainText(/met in \d+ of \d+ weeks?|nothing to count yet/)
  // A bad URL falls back to this week instead of failing.
  await page.goto('/statistics?view=year&from=2026-02-30')
  await expect(page.getByRole('button', { name: 'Week', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Next week' })).toBeDisabled()

  // Stopping the running session refreshes the statistics (task 037-v4): once it has ended,
  // the live part is gone, so without a refetch of ['stats'] today's bar would drop to 0.
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('button', { name: 'Stop' })).toHaveCount(0)
  await expect(async () => {
    const shown = Number(await page.locator(`svg g[data-day="${today}"]`).getAttribute('data-minutes'))
    expect(shown).toBeGreaterThanOrEqual(liveMinutes)
  }).toPass()
})
