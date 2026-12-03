import { expect, test } from './fixtures.ts'
import { sql } from './db.ts'

// P2-07: the session history on the Statistics page (UI_UX.md §2.4 card E, §5; task 044).
// One sign-up per run (local Auth rate limit, see auth.spec.ts). Sessions are written directly
// into the local database (e2e/db.ts), all in last week, so every time used is in the past.

test.use({ locale: 'en-US', timezoneId: 'Europe/Istanbul' })

const TZ = 'Europe/Istanbul'

test('history: list and pages, add, overlap error, edit across midnight, delete, timezone note', async ({ page }) => {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const email = `e2e-${id}@example.com`
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('e2e-pass-123')
  await page.getByLabel('Username').fill(`e2e_${id}`.slice(0, 20))
  await expect(page.getByText('This username is available')).toBeVisible()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL('/')

  const user = `(select id from auth.users where email = '${email}')`
  const monday = sql(`select (date_trunc('week', (now() at time zone '${TZ}')::date) - interval '7 days')::date`)
  const day = (n: number) => sql(`select ('${monday}'::date + ${n})::date`)
  const session = (start: string, minutes: number) => `
    with s as (
      insert into public.sessions (user_id, started_at, ended_at)
      select ${user}, ts, ts + make_interval(mins => ${minutes})
      from (select ('${start}'::timestamp at time zone '${TZ}') as ts) x
      returning id, user_id
    )
    insert into public.session_details (session_id, user_id, mode) select id, user_id, 'free' from s;`
  sql(`
    insert into public.courses (user_id, name) values (${user}, 'Calculus'), (${user}, 'Physics');
    insert into public.tasks (user_id, course_id, title)
      select ${user}, id, 'Chapter 1' from public.courses where user_id = ${user} and name = 'Calculus';
  `)
  // Monday 22:00–23:00 (60 min), Tuesday 10:00–11:00 (60 min), Friday: 21 sessions of 10 min.
  sql(session(`${monday} 22:00`, 60))
  sql(session(`${day(1)} 10:00`, 60))
  for (let hour = 0; hour < 21; hour += 1) sql(session(`${day(4)} ${String(hour).padStart(2, '0')}:00`, 10))

  await page.goto(`/statistics?view=week&from=${monday}`)
  const history = page.getByRole('region', { name: 'Sessions' })
  const rows = history.getByRole('listitem')
  const bar = (d: string) => page.locator(`svg g[data-day="${d}"]`)

  // Pages of 20, newest first; "Show more" loads the rest and disappears.
  await expect(rows).toHaveCount(20)
  await expect(rows.first()).toContainText('20:00–20:10')
  await history.getByRole('button', { name: 'Show more' }).click()
  await expect(rows).toHaveCount(23)
  await expect(history.getByRole('button', { name: 'Show more' })).toHaveCount(0)
  await expect(rows.last()).toContainText('22:00–23:00')
  await expect(rows.last()).toContainText('1 h')
  await expect(rows.last()).toContainText('Free')

  // Add by hand: focus moves into the dialog; the form checks the order of the times itself.
  const addButton = history.getByRole('button', { name: 'Add a session manually' })
  await addButton.click()
  const dialog = page.getByRole('dialog', { name: 'Add a session' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Start')).toBeFocused()
  await expect(dialog).toContainText(`Times are in ${TZ}`)
  await expect(dialog).not.toContainText('Your browser uses another timezone')
  await dialog.getByLabel('Start').fill(`${day(2)}T09:00`)
  await dialog.getByLabel('End').fill(`${day(2)}T08:00`)
  await dialog.getByRole('button', { name: 'Add session' }).click()
  await expect(dialog.getByText('The end must be after the start.')).toBeVisible()
  await dialog.getByLabel('End').fill(`${day(2)}T10:30`)
  // A task brings its course (K8, the timer's rule).
  await dialog.getByLabel('Task').selectOption({ label: 'Chapter 1' })
  await expect(dialog.getByLabel('Course')).toHaveValue(/.+/)
  await dialog.getByRole('button', { name: 'Add session' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(addButton).toBeFocused()
  const added = rows.filter({ hasText: '09:00–10:30' })
  await expect(added).toContainText('Calculus · Chapter 1')
  await expect(added).toContainText('Added manually')
  await expect(added).toContainText('1 h 30 min')
  await expect(bar(day(2))).toHaveAttribute('data-minutes', '90')

  // Overlap: the database's code as a clear message; the form stays open. Esc closes it.
  await addButton.click()
  await dialog.getByLabel('Start').fill(`${day(1)}T10:30`)
  await dialog.getByLabel('End').fill(`${day(1)}T11:30`)
  await dialog.getByRole('button', { name: 'Add session' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('This time overlaps another session.')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(addButton).toBeFocused()

  // Edit Monday's session across midnight: 23:30–00:40. The chart splits it at midnight
  // (SQL, ADR-0036): Monday 30 min, Tuesday 60 + 40 min.
  await expect(bar(monday)).toHaveAttribute('data-minutes', '60')
  const mondayRow = rows.filter({ hasText: '22:00–23:00' })
  await mondayRow.getByRole('button', { name: /^Edit the session of/ }).click()
  const edit = page.getByRole('dialog', { name: 'Edit session' })
  await expect(edit.getByLabel('Start')).toHaveValue(`${monday}T22:00`)
  await expect(edit.getByLabel('End')).toHaveValue(`${monday}T23:00`)
  await edit.getByLabel('Start').fill(`${monday}T23:30`)
  await edit.getByLabel('End').fill(`${day(1)}T00:40`)
  await edit.getByRole('button', { name: 'Save' }).click()
  await expect(edit).toHaveCount(0)
  const moved = rows.filter({ hasText: '23:30–00:40' })
  await expect(moved).toContainText('(+1 day)')
  await expect(moved).toContainText('1 h 10 min')
  await expect(bar(monday)).toHaveAttribute('data-minutes', '30')
  await expect(bar(day(1))).toHaveAttribute('data-minutes', '100')

  // Delete with confirmation: focus starts on Cancel; the row and its minutes go.
  await added.getByRole('button', { name: /^Delete the session of/ }).click()
  const confirm = page.getByRole('dialog', { name: 'Delete this session?' })
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await expect(confirm).toHaveCount(0)
  await expect(rows.filter({ hasText: '09:00–10:30' })).toHaveCount(0)
  await expect(bar(day(2))).toHaveAttribute('data-minutes', '0')

  // K9: another saved timezone than the browser's. The form names both, and the typed time is
  // read in the saved timezone (Tokyo, UTC+9) by SQL.
  sql(`update public.user_settings set timezone = 'Asia/Tokyo' where user_id = ${user};`)
  await page.reload()
  await history.getByRole('button', { name: 'Add a session manually' }).click()
  await expect(dialog).toContainText('Times are in Asia/Tokyo')
  await expect(dialog).toContainText(`Your browser uses another timezone (${TZ})`)
  await dialog.getByLabel('Start').fill(`${day(3)}T10:00`)
  await dialog.getByLabel('End').fill(`${day(3)}T11:00`)
  await dialog.getByRole('button', { name: 'Add session' }).click()
  await expect(dialog).toHaveCount(0)
  expect(
    sql(`select to_char(started_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI') from public.sessions
         where user_id = ${user} and is_manual`),
  ).toBe(`${day(3)} 01:00`)
})
