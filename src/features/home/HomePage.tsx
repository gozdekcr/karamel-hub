import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Page } from '@/shared/ui/Page'
import styles from './HomePage.module.css'

type Props = {
  /** The timer card (features/timer), passed in by the router: features do not import each
   * other (ADR-0029). */
  timerCard: ReactNode
}

// Minimal Home (P1-12): the timer card, two columns wide in the three-column grid of
// docs/design/home-mockup.dc.html. Greeting, goal rings, rooms, tasks, calendar and
// achievements arrive in their own tasks (ROADMAP.md).
export function HomePage({ timerCard }: Props) {
  const { t } = useTranslation('home')
  return (
    <Page title={t('title')} subtitle={t('subtitle')}>
      <div className={styles.grid}>{timerCard}</div>
    </Page>
  )
}
