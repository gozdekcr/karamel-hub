import { useTranslation } from 'react-i18next'
import type { Streak } from '@/data/stats/statsSchemas'
import styles from './HomePage.module.css'
import { streakBadgeText } from './texts'

// The streak badge next to the greeting (UI_UX.md §2.2, task 038-v2): the current and the
// longest streak, or an encouraging line at 0. Light pink pill with text in the text colour
// (9.02:1); the flame is a pink graphic (3.77:1 on light pink).
export function StreakBadge({ streak }: { streak: Streak }) {
  const { t } = useTranslation('home')
  const text = streakBadgeText(t, streak)
  return (
    <p className={styles.badge} data-testid="streak-badge">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" className={styles.flame}>
        <path
          d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5.5C10 10 11 11 12 11c0-3-1-6 0-9z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
      <span className={styles.badgeMain}>{text.main}</span>
      {text.longest && <span className={styles.badgeLongest}>· {text.longest}</span>}
    </p>
  )
}
