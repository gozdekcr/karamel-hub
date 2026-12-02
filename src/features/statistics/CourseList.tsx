import { useTranslation } from 'react-i18next'
import type { CourseRow } from '@/domain/stats/live'
import { Card } from '@/shared/ui/Card'
import styles from './StatisticsPage.module.css'
import { useStatsFormat } from './format'

// Per course (task 037-v2, D2–D4): a plain HTML list, largest first, the time as text; the
// bar is decoration (an SVG rect, no inline style). Archived courses are labelled, "No
// course" is last. Totals are rounded per course, so they are not shown as parts that add up
// exactly (ADR-0036).
export function CourseList({ rows, neverStudied }: { rows: readonly CourseRow[]; neverStudied: boolean }) {
  const { t } = useTranslation('statistics')
  const format = useStatsFormat()
  const largest = Math.max(1, ...rows.map((row) => row.minutes))

  return (
    <Card title={t('courses.title')}>
      {rows.length === 0 ? (
        <p className={styles.tileNote}>{neverStudied ? t('courses.empty') : t('courses.nothingInRange')}</p>
      ) : (
        <ul className={styles.courseList}>
          {rows.map((row) => (
            <li key={row.courseId ?? 'none'} className={styles.courseRow}>
              <span className={styles.courseName}>
                {row.courseId === null ? t('courses.noCourse') : row.name}
                {row.archived && <span className={styles.archived}> {t('courses.archived')}</span>}
              </span>
              <span className={styles.courseTime}>{format.duration(row.minutes)}</span>
              <svg className={styles.courseBar} viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                <rect className={styles.courseBarTrack} x={0} y={0} width={100} height={8} rx={4} />
                <rect className={styles.bar} x={0} y={0} width={(row.minutes / largest) * 100} height={8} rx={4} />
              </svg>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
