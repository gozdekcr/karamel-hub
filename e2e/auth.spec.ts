import { expect, test, type Page } from '@playwright/test'

// P1-05: sign up, sign in, sign out and the route guard, against the local Supabase stack
// (.env.local). Every test uses new users, so tests can run in parallel and repeatedly.
// Kept to a few Auth requests per run: the local stack allows 30 sign-ups and sign-ins per
// 5 minutes per IP (supabase/config.toml [auth.rate_limit]).

test.use({ locale: 'en-US' })

const PASSWORD = 'e2e-pass-123'

function newUser() {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  return { email: `e2e-${id}@example.com`, username: `e2e_${id}`.slice(0, 20) }
}

async function signUp(page: Page, user: { email: string; username: string }) {
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByLabel('Username').fill(user.username)
  await expect(page.getByText('This username is available')).toBeVisible()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL('/')
}

async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

test('sign up, sign out, sign in, stay signed in after a reload, sign out', async ({ page }) => {
  const user = newUser()

  await signUp(page, user)
  // The greeting uses the display name, which starts as the username (ADR-0033).
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Hello, ${user.username}!`)

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/sign-in')

  await signIn(page, user.email)
  await expect(page).toHaveURL('/')

  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Hello, ${user.username}!`)

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/sign-in')
  await page.goto('/')
  await expect(page).toHaveURL('/sign-in')
})

test('a signed-in user who opens sign-in or sign-up goes to Home', async ({ page }) => {
  await signUp(page, newUser())
  await page.goto('/sign-in')
  await expect(page).toHaveURL('/')
  await page.goto('/sign-up')
  await expect(page).toHaveURL('/')
})

test('a taken username is reported while typing, in any case, and blocks the sign-up', async ({
  page,
}) => {
  const existing = newUser()
  await signUp(page, existing)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/sign-in')

  await page.goto('/sign-up')
  await page.getByLabel('Email').fill(newUser().email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByLabel('Username').fill(existing.username.toUpperCase())
  await expect(page.getByText('This username is taken or reserved')).toBeVisible()

  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('alert')).toHaveText('This username is taken or reserved')
  await expect(page).toHaveURL('/sign-up')
})

test('a reserved username is reported while typing', async ({ page }) => {
  await page.goto('/sign-up')
  await page.getByLabel('Username').fill('karamel')
  await expect(page.getByText('This username is taken or reserved')).toBeVisible()
})

test('the form shows field errors before sending anything', async ({ page }) => {
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill('not-an-email')
  await page.getByLabel('Password').fill('123')
  await page.getByLabel('Username').fill('ca..gla')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('Enter a valid email address')).toBeVisible()
  await expect(page.getByText('The password must have at least 6 characters')).toBeVisible()
  await expect(page.getByText('The username cannot contain two dots in a row')).toBeVisible()
  await expect(page).toHaveURL('/sign-up')
})

test('a wrong password is refused', async ({ page }) => {
  await page.goto('/sign-in')
  await signIn(page, newUser().email, 'wrong-password')
  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect')
  await expect(page).toHaveURL('/sign-in')
})

test('the language can be switched before signing in', async ({ page }) => {
  await page.goto('/sign-in')
  await page.getByRole('button', { name: 'Türkçe' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Giriş yap')
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  await page.getByRole('link', { name: 'Kayıt ol' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kayıt ol')
})
