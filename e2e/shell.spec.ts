import { expect, test } from './fixtures.ts'

// P1-06: the signed-in layout (left menu, Karamel, coming-soon pages). One sign-up per run
// (local Auth rate limit, see auth.spec.ts).

test.use({ locale: 'en-US' })

const MENU = [
  'Home',
  'Courses and tasks',
  'Statistics',
  'Rooms',
  'Karamel and shop',
  'Achievements',
  'Settings',
]

test('the app layout: menu, Karamel, coming-soon pages, sign-out', async ({ page }) => {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill(`e2e-${id}@example.com`)
  await page.getByLabel('Password').fill('e2e-pass-123')
  await page.getByLabel('Username').fill(`e2e_${id}`.slice(0, 20))
  await expect(page.getByText('This username is available')).toBeVisible()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL('/')

  const menu = page.getByRole('navigation', { name: 'Main menu' })
  await expect(menu.getByRole('list').getByRole('link')).toHaveText(MENU)
  await expect(menu.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')

  // Karamel above the menu: the real image from public/art/, loaded.
  const karamel = menu.getByRole('img', { name: 'Karamel, your cat' })
  await expect(karamel).toHaveAttribute('src', '/art/cats/karamel.png')
  expect(await karamel.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)

  // A built page (Rooms since P3-06, task 055).
  await menu.getByRole('link', { name: 'Rooms' }).click()
  await expect(page).toHaveURL('/rooms')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rooms')
  await expect(page.getByText('This page is coming soon.')).toHaveCount(0)
  await expect(menu.getByRole('link', { name: 'Rooms' })).toHaveAttribute('aria-current', 'page')
  await expect(menu.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')

  // A page that is not built yet.
  await menu.getByRole('link', { name: 'Achievements' }).click()
  await expect(page).toHaveURL('/achievements')
  await expect(page.getByText('This page is coming soon.')).toBeVisible()

  // The Karamel card opens the Karamel page.
  await menu.getByRole('link', { name: /Dress up/ }).click()
  await expect(page).toHaveURL('/karamel')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Karamel and shop')

  // At the smallest supported width the page does not scroll sideways (UI_UX.md §1).
  await page.setViewportSize({ width: 1024, height: 768 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1024)
  // ... and the whole menu, sign-out included, is in view without scrolling the menu.
  await expect(menu.getByRole('button', { name: 'Sign out' })).toBeInViewport()
  expect(await menu.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0)

  await menu.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/sign-in')
})
