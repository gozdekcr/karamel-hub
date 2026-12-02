import type { MenuIconName } from './MenuIcon'

// The left menu (UI_UX.md §1; names as in docs/design/home-mockup.dc.html, task 021).
// Pages that are not built yet show "coming soon" until their task (ROADMAP.md).
export type MenuItem = {
  key: Exclude<MenuIconName, 'signOut'>
  path: string
  /** true while the page is only a "coming soon" placeholder. */
  comingSoon: boolean
}

export const MENU_ITEMS: readonly MenuItem[] = [
  { key: 'home', path: '/', comingSoon: false },
  { key: 'courses', path: '/courses', comingSoon: false }, // P1-08
  { key: 'statistics', path: '/statistics', comingSoon: true }, // Phase 2
  { key: 'rooms', path: '/rooms', comingSoon: true }, // Phase 3
  { key: 'karamel', path: '/karamel', comingSoon: true }, // Phase 4
  { key: 'achievements', path: '/achievements', comingSoon: true }, // Phase 4
  { key: 'settings', path: '/settings', comingSoon: false }, // P1-13
]
