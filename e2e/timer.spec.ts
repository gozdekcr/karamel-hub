import { expect, test, type Page } from '@playwright/test'
import { moveUserTimeBack, sql } from './db.ts'

// P1-12: the timer card on Home and the timer strip on other pages (UI_UX.md §1, §2.2, §3.3).
// One sign-up per run (local Auth rate limit, see auth.spec.ts). Time passing is simulated by
// moving the user's sessions into the past in the database (e2e/db.ts), because the timer
// uses the server's clock.

test.use({ locale: 'en-US' })

const MIN = 60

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

test('timer: free session, Pomodoro with break and Continue, strip on other pages', async ({ page }) => {
  test.setTimeout(90_000)
  const email = await signUp(page)
  const menu = page.getByRole('navigation', { name: 'Main menu' })
  const card = page.getByRole('region', { name: 'Study session' })
  const strip = page.getByRole('region', { name: 'Current session' })
  const timer = card.getByRole('timer')

  // A course and a task to link (optional pickers).
  await menu.getByRole('link', { name: 'Courses and tasks' }).click()
  await page.getByLabel('Course name').fill('Math')
  await page.getByRole('button', { name: 'Add course' }).click()
  const math = page.getByRole('region', { name: 'Math' })
  await math.getByLabel('New task').fill('Chapter 1')
  await math.getByRole('button', { name: 'Add task' }).click()
  await expect(math.getByRole('checkbox', { name: 'Chapter 1' })).toBeVisible()
  // No session: no strip.
  await expect(strip).toHaveCount(0)

  // Before a session: Pomodoro is chosen, 25:00.
  await menu.getByRole('link', { name: 'Home' }).click()
  const modes = card.getByRole('group', { name: 'Timer mode' })
  await expect(modes.getByRole('button', { name: 'Pomodoro' })).toHaveAttribute('aria-pressed', 'true')
  await expect(timer).toHaveText('25:00')
  // Never had a session: a line invites the first one (UI_UX.md §4).
  const firstSession = card.getByText('Ready for your first session?')
  await expect(firstSession).toBeVisible()

  // 1. Free session: start with a task (its course comes along), pause, resume, stop.
  await modes.getByRole('button', { name: 'Free' }).click()
  await expect(timer).toHaveText('0:00')
  await card.getByLabel('Task').selectOption({ label: 'Chapter 1' })
  await expect(card.getByLabel('Course')).toHaveValue(/.+/)
  await card.getByRole('button', { name: 'Start' }).click()
  await expect(card.getByText('Studying', { exact: true })).toBeVisible()
  await expect(card.getByText('Math · Chapter 1')).toBeVisible()
  await expect(timer).toHaveText(/^0:0\d$/)
  // Stored with the mode, course and task.
  expect(
    sql(`select d.mode, c.name, t.title from public.session_details d
         join public.courses c on c.id = d.course_id join public.tasks t on t.id = d.task_id
         join auth.users u on u.id = d.user_id where u.email = '${email}'`),
  ).toBe('free|Math|Chapter 1')

  await card.getByRole('button', { name: 'Pause' }).click()
  await expect(card.getByText('Paused', { exact: true })).toBeVisible()
  const pausedAt = await timer.textContent()
  await page.waitForTimeout(2100)
  await expect(timer).toHaveText(pausedAt ?? '') // a pause does not count
  await card.getByRole('button', { name: 'Resume' }).click()
  await expect(card.getByText('Studying', { exact: true })).toBeVisible()

  // Ten minutes later (server time): the clock follows the stored times, also after a reload.
  moveUserTimeBack(email, 10 * MIN)
  await page.reload()
  await expect(timer).toHaveText(/^(9:5\d|10:0\d)$/)

  // The strip on another page: mode, state, study time and Stop.
  await menu.getByRole('link', { name: 'Courses and tasks' }).click()
  await expect(strip).toContainText('Free')
  await expect(strip).toContainText('Studying')
  await expect(strip.getByRole('timer')).toHaveText(/^(9:5\d|10:0\d)$/)

  await menu.getByRole('link', { name: 'Home' }).click()
  await expect(strip).toHaveCount(0) // not on Home (UI_UX.md §1)
  await card.getByRole('button', { name: 'Stop' }).click()
  await expect(card.getByRole('status')).toHaveText(/^Session saved: (9|10) min of study\.$/)
  await expect(timer).toHaveText('0:00')
  await expect(firstSession).toHaveCount(0)

  // 2. Pomodoro: no manual pause; the break starts by itself at 25:00.
  await modes.getByRole('button', { name: 'Pomodoro' }).click()
  await card.getByRole('button', { name: 'Start' }).click()
  await expect(card.getByText('Focus · round 1')).toBeVisible()
  await expect(timer).toHaveText(/^(25:00|24:5\d)$/)
  await expect(card.getByRole('button', { name: 'Pause' })).toHaveCount(0)

  // Three seconds before the end of the work phase; the page turns to the break on its own.
  moveUserTimeBack(email, 25 * MIN - 3)
  await page.reload()
  await expect(card.getByText('Focus · round 1')).toBeVisible()
  await expect(card.getByText('Break · round 1')).toBeVisible({ timeout: 10_000 })
  await expect(card.getByText('Studied this session: 25 min')).toBeVisible()
  // Stored as a pause from the exact phase end (#68).
  await expect
    .poll(() =>
      sql(`select p.started_at = s.started_at + interval '25 minutes'
           from public.session_pauses p join public.sessions s on s.id = p.session_id
           join auth.users u on u.id = s.user_id
           where u.email = '${email}' and s.ended_at is null and p.ended_at is null`),
    )
    .toBe('t')

  // The strip shows the break, and Continue there starts the next work phase (task 027-v2).
  await menu.getByRole('link', { name: 'Courses and tasks' }).click()
  await expect(strip).toContainText('Pomodoro')
  await expect(strip).toContainText(/Break · 4:5\d left/)
  await strip.getByRole('button', { name: 'Continue' }).click()
  await expect(strip).toContainText('Studying')
  await expect(strip.getByRole('button', { name: 'Continue' })).toHaveCount(0)
  await menu.getByRole('link', { name: 'Home' }).click()
  await expect(card.getByText('Focus · round 2')).toBeVisible()
  await card.getByRole('button', { name: 'Stop' }).click()
  await expect(card.getByRole('status')).toHaveText('Session saved: 25 min of study.')

  // 3. The page was closed during the phase end: 40 minutes later the break is stored from
  // 25:00, so the 15 minutes away are not study time.
  await card.getByRole('button', { name: 'Start' }).click()
  await expect(card.getByText('Focus · round 1')).toBeVisible()
  await page.goto('about:blank')
  moveUserTimeBack(email, 40 * MIN)
  await page.goto('/')
  await expect(card.getByText('The break is over. Ready for the next 25 minutes?')).toBeVisible()
  await expect(card.getByText('Studied this session: 25 min')).toBeVisible()
  // Continue on the card, also after the 5 minutes; the 15 minutes away stay a break.
  await card.getByRole('button', { name: 'Continue' }).click()
  await expect(card.getByText('Focus · round 2')).toBeVisible()
  await card.getByRole('button', { name: 'Stop' }).click()
  await expect(card.getByRole('status')).toHaveText('Session saved: 25 min of study.')
  expect(
    sql(`select count(*) from public.sessions s join auth.users u on u.id = s.user_id
         where u.email = '${email}' and s.ended_at is not null`),
  ).toBe('3')
})
