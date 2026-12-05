import { expect, test } from './fixtures.ts'

// Signed out, every page except sign-in, sign-up and "not found" leads to sign-in (P1-05).
test.describe('smoke', () => {
  test.describe('Turkish browser', () => {
    test.use({ locale: 'tr-TR' })

    test('shows the sign-in page in Turkish', async ({ page }) => {
      await page.goto('/')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Giriş yap')
      await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
    })
  })

  test.describe('English browser', () => {
    test.use({ locale: 'en-US' })

    test('shows the sign-in page in English', async ({ page }) => {
      await page.goto('/')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in')
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    })

    test('shows the not-found page for an unknown path', async ({ page }) => {
      await page.goto('/does-not-exist')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found')
    })
  })

  test('uses Nunito', async ({ page }) => {
    await page.goto('/')
    const heading = page.getByRole('heading', { level: 1 })
    await expect(heading).toBeVisible()
    const family = await heading.evaluate((el) => getComputedStyle(el).fontFamily)
    expect(family).toContain('Nunito Variable')
    // Under load the check ran before the font had loaded (task 060). `fonts.ready` alone was not
    // enough: it resolves at once if the page has not started the load yet, so retry the check.
    // The font is not loaded here by the test: it must be the page that loads it.
    await expect
      .poll(() =>
        page.evaluate(async () => {
          await document.fonts.ready
          return document.fonts.check('800 16px "Nunito Variable"')
        }),
      )
      .toBe(true)
  })
})
