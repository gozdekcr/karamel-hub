import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { GoalStatus } from '@/domain/stats/goals'
import { STREAK_DAY_MINUTES } from '@/domain/stats/streakRing'
import { useDuration } from '@/shared/format/duration'
import { Card } from '@/shared/ui/Card'
import { Ring } from '@/shared/ui/Ring'
import { CardState } from './CardState'
import styles from './HomePage.module.css'
import type { useHome } from './useHome'

type Props = { home: ReturnType<typeof useHome> }

// The goal rings (UI_UX.md §2.2, task 038-v2): daily, weekly and streak. The rings are
// decorative; each row's text carries its value ("Daily goal  45 min / 1 h 30 min"), so a
// screen reader reads it as text. Without a goal the row has a link to Settings instead of
// a ring (§4). Ring colours: accent (3.88:1 on the card) and pink (4.05:1), both ≥ 3:1.
export function GoalsCard({ home }: Props) {
  const { t } = useTranslation('home')
  const duration = useDuration()

  if (home.state !== 'ready') {
    return (
      <Card title={t('goals.title')}>
        <CardState {...home} />
      </Card>
    )
  }

  const goalRow = (key: 'daily' | 'weekly', status: GoalStatus) => (
    <li
      className={styles.ringRow}
      data-goal={key}
      data-minutes={status.kind === 'set' ? status.minutes : undefined}
    >
      {status.kind === 'set' && <Ring progress={status.progress} />}
      <div className={styles.ringText}>
        <h3 className={styles.ringTitle}>{t(`goals.${key}`)}</h3>
        {status.kind === 'set' ? (
          <p className={styles.ringValue}>
            {t('goals.ofGoal', { done: duration(status.minutes), goal: duration(status.goal) })}
          </p>
        ) : (
          <>
            <p className={styles.ringValue}>{t('goals.noGoal')}</p>
            <Link to="/settings" className={styles.link}>
              {t('goals.setGoal')}
            </Link>
          </>
        )}
      </div>
    </li>
  )

  const { streak, streakDay } = home
  return (
    <Card title={t('goals.title')}>
      <ul className={styles.rings}>
        {goalRow('daily', home.daily)}
        {goalRow('weekly', home.weekly)}
        <li className={styles.ringRow} data-goal="streak">
          {/* The ring fills toward the 25 minutes that count today; the number is the
              streak from the database (finished sessions, K3); ✓ once today counts. */}
          <Ring progress={streakDay.progress} tone="pink">
            {streakDay.counted ? '✓' : String(streak.current)}
          </Ring>
          <div className={styles.ringText}>
            <h3 className={styles.ringTitle}>{t('goals.streak')}</h3>
            <p className={styles.ringValue}>
              {t('goals.streakDays', { count: streak.current })}
              {' · '}
              {streakDay.counted
                ? t('goals.streakCounted')
                : t('goals.streakToday', {
                    minutes: Math.min(home.todayMinutes, STREAK_DAY_MINUTES),
                    target: STREAK_DAY_MINUTES,
                  })}
            </p>
          </div>
        </li>
      </ul>
    </Card>
  )
}
