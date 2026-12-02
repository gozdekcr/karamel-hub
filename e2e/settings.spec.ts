import { expect, test } from './fixtures.ts'
import { sql } from './db.ts'

// P1-13: Settings — username, display name, language, timezone (UI_UX.md §2.9). One sign-up
// per run (local Auth rate limit, see auth.spec.ts).

test.use({ locale: 'en-US', timezoneId: 'Europe/Istanbul' })

test('settings: profile, language and timezone are saved', async ({ page }) => {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const email = `e2e-${id}@example.com`
  const username = `e2e_${id}`.slice(0, 20)
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('e2e-pass-123')
  await page.getByLabel('Username').fill(username)
  await expect(page.getByText('This username is available')).toBeVisible()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL('/')

  const menu = page.getByRole('navigation', { name: 'Main menu' })
  await menu.getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL('/settings')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')

  // The saved values: username, display name (= username at sign-up), browser timezone.
  const profile = page.getByRole('region', { name: 'Profile' })
  const usernameField = profile.getByLabel('Username')
  const displayNameField = profile.getByLabel('Display name')
  await expect(usernameField).toHaveValue(username)
  await expect(displayNameField).toHaveValue(username)
  await expect(profile.getByText('This is your current username')).toBeVisible()
  await expect(page.getByLabel('Your timezone')).toHaveValue('Europe/Istanbul')

  // Limits before sending (Zod): empty display name, too long, bad username.
  await displayNameField.fill('   ')
  await usernameField.fill('a.')
  await profile.getByRole('button', { name: 'Save profile' }).click()
  await expect(profile.getByText('Enter a display name.')).toBeVisible()
  await expect(profile.getByText('The username must have at least 3 characters')).toBeVisible()
  await displayNameField.fill('x'.repeat(31))
  await expect(profile.getByText('31/30')).toBeVisible()
  await profile.getByRole('button', { name: 'Save profile' }).click()
  await expect(profile.getByText('The display name can have at most 30 characters.')).toBeVisible()

  // A reserved username is reported while typing and not saved.
  await usernameField.fill('admin')
  await expect(profile.getByText('This username is taken or reserved')).toBeVisible()
  await displayNameField.fill('Çağla')
  await profile.getByRole('button', { name: 'Save profile' }).click()
  await expect(profile.getByRole('alert')).toHaveText('This username is taken or reserved.')

  // A new username (lower-cased) and a display name with Turkish letters (trimmed).
  const newUsername = `n_${id}`.slice(0, 20)
  await usernameField.fill(newUsername.toUpperCase())
  await expect(profile.getByText('This username is available')).toBeVisible()
  await displayNameField.fill('  Çağla Şimşek  ')
  await expect(profile.getByText(/^12\/30/)).toBeVisible()
  await profile.getByRole('button', { name: 'Save profile' }).click()
  await expect(profile.getByRole('status')).toHaveText('Profile saved.')
  expect(
    sql(`select p.username, p.display_name from public.profiles p
         join auth.users u on u.id = p.user_id where u.email = '${email}'`),
  ).toBe(`${newUsername}|Çağla Şimşek`)

  // Timezone.
  await page.getByLabel('Your timezone').selectOption('Asia/Tokyo')
  await page.getByRole('button', { name: 'Save timezone' }).click()
  await expect(page.getByRole('region', { name: 'Timezone' }).getByRole('status')).toHaveText(
    'Timezone saved.',
  )

  // Language: the whole app switches to Turkish at once ...
  const language = page.getByRole('group', { name: 'App language' })
  await expect(language.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
  await language.getByRole('button', { name: 'Türkçe' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ayarlar')
  // The menu too, its own label included.
  await expect(
    page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Ana sayfa' }),
  ).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  expect(
    sql(`select s.language, s.timezone from public.user_settings s
         join auth.users u on u.id = s.user_id where u.email = '${email}'`),
  ).toBe('tr|Asia/Tokyo')

  // ... and stays Turkish after a reload, although the browser prefers English: the saved
  // setting wins after sign-in.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ayarlar')
  await expect(page.getByLabel('Kullanıcı adı')).toHaveValue(newUsername)
  await expect(page.getByLabel('Görünen ad')).toHaveValue('Çağla Şimşek')
  await expect(page.getByLabel('Saat dilimin')).toHaveValue('Asia/Tokyo')

  // Back to English.
  await page.getByRole('group', { name: 'Uygulama dili' }).getByRole('button', { name: 'English' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')

  // The Home greeting uses the new display name (task 028-v2).
  await menu.getByRole('link', { name: 'Home' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hello, Çağla Şimşek!')

  // Goals (P2-03): hours + minutes, stored as minutes; empty = no goal. Same user (one
  // sign-up per run).
  await menu.getByRole('link', { name: 'Settings' }).click()
  const goals = page.getByRole('region', { name: 'Goals' })
  const daily = goals.getByRole('group', { name: 'Daily goal' })
  const weekly = goals.getByRole('group', { name: 'Weekly goal' })
  const goalsInDb = () =>
    sql(`select s.daily_goal_minutes, s.weekly_goal_minutes from public.user_settings s
         join auth.users u on u.id = s.user_id where u.email = '${email}'`)
  await expect(daily.getByLabel('Hours')).toHaveValue('')
  await expect(daily.getByLabel('Minutes')).toHaveValue('')
  await expect(weekly.getByLabel('Hours')).toHaveValue('')
  expect(goalsInDb()).toBe('|')

  // Refused before sending (Zod), each goal with its own message.
  await daily.getByLabel('Hours').fill('1')
  await daily.getByLabel('Minutes').fill('60')
  await weekly.getByLabel('Hours').fill('abc')
  await goals.getByRole('button', { name: 'Save goals' }).click()
  await expect(daily.getByRole('alert')).toHaveText('Minutes must be between 0 and 59.')
  await expect(weekly.getByRole('alert')).toHaveText('Enter whole numbers only.')
  await expect(daily.getByLabel('Hours')).toHaveAttribute('aria-invalid', 'true')
  await daily.getByLabel('Hours').fill('24')
  await daily.getByLabel('Minutes').fill('1')
  await weekly.getByLabel('Hours').fill('0')
  await weekly.getByLabel('Minutes').fill('0')
  await goals.getByRole('button', { name: 'Save goals' }).click()
  await expect(daily.getByRole('alert')).toHaveText('A goal can be at most 24 hours.')
  await expect(weekly.getByRole('alert')).toHaveText(
    'A goal must be at least 1 minute. Leave both fields empty for no goal.',
  )
  expect(goalsInDb()).toBe('|')

  // Saved: 1 h 30 min a day, 10 h a week (the empty minutes count as 0).
  await daily.getByLabel('Hours').fill('1')
  await daily.getByLabel('Minutes').fill('30')
  await weekly.getByLabel('Hours').fill('10')
  await weekly.getByLabel('Minutes').fill('')
  await goals.getByRole('button', { name: 'Save goals' }).click()
  await expect(goals.getByRole('status')).toHaveText('Goals saved.')
  await expect(weekly.getByLabel('Minutes')).toHaveValue('0') // the stored value
  expect(goalsInDb()).toBe('90|600')

  // Still there after a reload.
  await page.reload()
  await expect(daily.getByLabel('Hours')).toHaveValue('1')
  await expect(daily.getByLabel('Minutes')).toHaveValue('30')
  await expect(weekly.getByLabel('Hours')).toHaveValue('10')
  await expect(weekly.getByLabel('Minutes')).toHaveValue('0')

  // Clearing the daily goal: both fields empty.
  await daily.getByLabel('Hours').fill('')
  await daily.getByLabel('Minutes').fill('')
  await goals.getByRole('button', { name: 'Save goals' }).click()
  await expect(goals.getByRole('status')).toHaveText('Goals saved.')
  expect(goalsInDb()).toBe('|600')
  await page.reload()
  await expect(daily.getByLabel('Hours')).toHaveValue('')
  await expect(daily.getByLabel('Minutes')).toHaveValue('')
  await expect(weekly.getByLabel('Hours')).toHaveValue('10')
})
