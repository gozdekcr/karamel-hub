import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useMySettings } from '@/data/settings/useMySettings'
import { Page } from '@/shared/ui/Page'
import { GoalsCard } from './GoalsCard'
import styles from './HomePage.module.css'
import { StreakBadge } from './StreakBadge'
import { StudyCalendar } from './StudyCalendar'
import { TodayTasksCard } from './TodayTasksCard'
import { useHome } from './useHome'

type Props = {
  /** The timer card (features/timer), passed in by the router: features do not import each
   * other (ADR-0029). */
  timerCard: ReactNode
  /** The "My rooms" card (features/rooms), passed in the same way (P3-09, task 062). */
  roomsCard: ReactNode
}

// Home (UI_UX.md §2.2; P1-12, P2-05). The greeting with the display name (task 028-v2) and
// the streak badge; in the three-column grid of docs/design/home-mockup.dc.html: the timer
// card (two columns) beside the goal rings, then Today's tasks beside the study calendar
// (two columns, so its days reach 44 px; task 038-v2), then My rooms across the full width
// (P3-09, task 062, Q1 (c)). Cards of later phases (the coin badge, the achievements strip)
// are not shown until their phase (K5).
export function HomePage({ timerCard, roomsCard }: Props) {
  const { t } = useTranslation('home')
  const displayName = useMySettings().data?.displayName
  const home = useHome()
  // Until the profile is loaded (or if it cannot be), the greeting has no name.
  const title = displayName ? t('greeting', { name: displayName }) : t('greetingNoName')
  return (
    <Page
      title={title}
      subtitle={t('subtitle')}
      aside={home.state === 'ready' ? <StreakBadge streak={home.streak} /> : undefined}
    >
      <div className={styles.grid}>
        {timerCard}
        <GoalsCard home={home} />
        <TodayTasksCard />
        <StudyCalendar home={home} />
        <div className={styles.fullRow}>{roomsCard}</div>
      </div>
    </Page>
  )
}
