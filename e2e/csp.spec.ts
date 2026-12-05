import { expect, test, type Page } from './fixtures.ts'

// Security headers (task 031, SECURITY.md X4). Runs only against the production build with
// the deploy's headers (npm run test:e2e:preview); the dev server sends none. The rest of the
// suite runs there too, so every flow is exercised under the CSP; this test also fails on
// any CSP violation the browser reports.

test.use({ locale: 'en-US' })

function collectViolations(page: Page): string[] {
  const violations: string[] = []
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) violations.push(message.text())
  })
  return violations
}

test('security headers are sent and the app works under the CSP', async ({ page, baseURL }) => {
  test.skip(!baseURL?.includes(':4173'), 'only against the preview build (npm run test:e2e:preview)')
  const violations = collectViolations(page)

  // The headers, on the start page and on the SPA fallback for a deep link.
  // /invite/<token> too (task 055): the token must not leave the page as a Referer.
  for (const path of ['/', '/courses', `/invite/${'A'.repeat(43)}`]) {
    const response = await page.goto(path)
    const headers = response?.headers() ?? {}
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
    expect(headers['content-security-policy']).toContain("script-src 'self'")
    expect(headers['content-security-policy']).toMatch(/connect-src 'self' http:\/\/127\.0\.0\.1:54321 ws:\/\/127\.0\.0\.1:54321/)
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['referrer-policy']).toBe('no-referrer')
  }
  // The invite path stored a (made-up) pending invite; sign-up below must go Home.
  await page.evaluate(() => window.sessionStorage.clear())

  // Sign up, the font, the timer and the settings: everything loads under the CSP.
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill(`e2e-${id}@example.com`)
  await page.getByLabel('Password').fill('e2e-pass-123')
  await page.getByLabel('Username').fill(`e2e_${id}`.slice(0, 20))
  await expect(page.getByText('This username is available')).toBeVisible()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('img', { name: 'Karamel, your cat' })).toBeVisible()
  expect(await page.evaluate(() => document.fonts.check('16px "Nunito Variable"'))).toBe(true)

  const card = page.getByRole('region', { name: 'Study session' })
  await card.getByRole('button', { name: 'Start' }).click()
  await expect(card.getByText('Focus · round 1')).toBeVisible()
  await card.getByRole('button', { name: 'Stop' }).click()
  await expect(card.getByRole('status')).toHaveText(/^Session saved/)

  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('region', { name: 'Profile' })).toBeVisible()

  // Rooms (task 055): create a room; the user's private Realtime channel connects under the CSP.
  // Task 057: the room's channel too (Presence, chat), and a chat message goes and comes back.
  const joinedTopic = (prefix: string) =>
    new Promise<void>((resolve) => {
      page.on('websocket', (socket) => {
        socket.on('framereceived', ({ payload }) => {
          const text = typeof payload === 'string' ? payload : payload.toString()
          if (text.includes(`realtime:${prefix}`) && text.includes('phx_reply') && text.includes('"ok"')) resolve()
        })
      })
    })
  const joined = Promise.all([joinedTopic('user:'), joinedTopic('room:')])
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Rooms' }).click()
  await page.getByRole('button', { name: 'Create room' }).click()
  await page.getByLabel('Room name').fill('CSP Room')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('CSP Room')
  await page.reload()
  await expect(page.getByRole('region', { name: 'Invite link' })).toBeVisible()
  await joined
  await page.getByRole('textbox', { name: 'Message' }).fill('hello under the CSP')
  await page.getByRole('textbox', { name: 'Message' }).press('Enter')
  await expect(page.getByRole('log', { name: 'Room chat' })).toContainText('hello under the CSP')
  await expect(page.getByRole('region', { name: 'Time in this room' }).getByText('Room total', { exact: true })).toBeVisible()

  expect(violations).toEqual([])
})
