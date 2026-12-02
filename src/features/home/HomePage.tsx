import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useMySettings } from '@/data/settings/useMySettings'
import { Page } from '@/shared/ui/Page'
import styles from './HomePage.module.css'

type Props = {
  /** The timer card (features/timer), passed in by the router: features do not import each
   * other (ADR-0029). */
  timerCard: ReactNode
}

// Minimal Home (P1-12): the greeting with the display name (UI_UX.md §2.2: one key with the
// name as a parameter; task 028-v2) and the timer card, two columns wide in the three-column
// grid of docs/design/home-mockup.dc.html. Coin and streak badges, goal rings, rooms, tasks,
// calendar and achievements arrive in their own tasks (ROADMAP.md).
export function HomePage({ timerCard }: Props) {
  const { t } = useTranslation('home')
  const displayName = useMySettings().data?.displayName
  // Until the profile is loaded (or if it cannot be), the greeting has no name.
  const title = displayName ? t('greeting', { name: displayName }) : t('greetingNoName')
  return (
    <Page title={title} subtitle={t('subtitle')}>
      <div className={styles.grid}>{timerCard}</div>
    </Page>
  )
}
