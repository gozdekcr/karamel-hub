import type { Browser, BrowserContext, Page } from '@playwright/test'
import { localStack, type TestUser } from '../tests/localStack.ts'

// A browser already signed in as a test user, without another sign-in (task 055): the
// user's API session is put into the page's localStorage under supabase-js's key, as if the
// app had signed in itself. Sign-ins count toward the local limit of 30 per 5 minutes
// (config.toml), which the whole e2e suite shares. The app and the tests use the same local
// URL (.env.local and `supabase status`).

function storageKey(): string {
  return `sb-${new URL(localStack().url).hostname.split('.')[0]}-auth-token`
}

export async function signedInContext(browser: Browser, baseURL: string, user: TestUser): Promise<BrowserContext> {
  const { data } = await user.client.auth.getSession()
  if (!data.session) throw new Error('test user has no session')
  return browser.newContext({
    viewport: { width: 1280, height: 800 },
    storageState: {
      cookies: [],
      origins: [{ origin: new URL(baseURL).origin, localStorage: [{ name: storageKey(), value: JSON.stringify(data.session) }] }],
    },
  })
}

export async function signedInPage(browser: Browser, baseURL: string, user: TestUser): Promise<Page> {
  const context = await signedInContext(browser, baseURL, user)
  return context.newPage()
}

/** The pending invite of the page's tab (session storage), or null. */
export function pendingInviteOf(page: Page): Promise<string | null> {
  return page.evaluate(() => window.sessionStorage.getItem('karamel.pendingInvite'))
}
