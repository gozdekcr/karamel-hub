import { useTranslation } from 'react-i18next'
import {
  COURSE_NAME_MAX,
  courseNameKey,
  courseNameSchema,
  type Course,
  type CourseErrorCode,
} from '@/data/courses/coursesSchemas'
import { useCourses, useTasks } from '@/data/courses/useCourses'
import { groupCourses } from '@/domain/courses/taskList'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Page } from '@/shared/ui/Page'
import styles from './CoursesPage.module.css'
import { CourseCard } from './CourseCard'
import { TextForm } from './TextForm'
import { useCourseWrites } from './useCourses'
import { WriteFailed } from './WriteFailed'

// Courses and tasks (UI_UX.md §2.3, P1-08): add, rename, archive and restore courses; add,
// edit, mark done and delete tasks. Owner-only data (#49); RLS returns only the user's rows.
export function CoursesPage() {
  const { t } = useTranslation(['courses', 'common'])
  const courses = useCourses()
  const tasks = useTasks()
  const writes = useCourseWrites()

  let content
  if (courses.isPending || tasks.isPending) {
    content = (
      <Card>
        <p role="status">{t('loading')}</p>
      </Card>
    )
  } else if (courses.isError || tasks.isError) {
    content = (
      <Card>
        <p role="alert">{t('loadFailed')}</p>
        <div>
          <Button
            variant="secondary"
            onClick={() => {
              void courses.refetch()
              void tasks.refetch()
            }}
          >
            {t('retry')}
          </Button>
        </div>
      </Card>
    )
  } else {
    const all = courses.data
    const groups = groupCourses(all, tasks.data)
    const activeCourses = groups.active.map((group) => group.course)
    // Same rule as the unique index (task 022): trimmed, case-insensitive, archived included.
    const checkName = (name: string, exceptId?: string): CourseErrorCode | null =>
      all.some((c) => c.id !== exceptId && courseNameKey(c.name) === courseNameKey(name))
        ? 'nameTaken'
        : null

    content = (
      <>
        <Card title={t('addCourse.title')}>
          <TextForm
            id="new-course"
            label={t('addCourse.label')}
            submitLabel={t('addCourse.submit')}
            schema={courseNameSchema}
            limit={COURSE_NAME_MAX}
            check={(name) => checkName(name)}
            onSubmit={(name) => writes.addCourse.mutateAsync([name])}
          />
        </Card>
        {all.length === 0 && tasks.data.length === 0 && (
          <p className={styles.muted}>{t('empty')}</p>
        )}
        <div className={styles.grid}>
          {groups.active.map(({ course, tasks: courseTasks }) => (
            <CourseCard
              key={course.id}
              course={course}
              tasks={courseTasks}
              activeCourses={activeCourses}
              checkName={checkName}
            />
          ))}
          <CourseCard
            course={null}
            tasks={groups.withoutCourse}
            activeCourses={activeCourses}
            checkName={checkName}
          />
        </div>
        {groups.archived.length > 0 && <ArchiveSection courses={groups.archived} />}
      </>
    )
  }

  return (
    <Page title={t('common:menu.courses')} subtitle={t('subtitle')}>
      {content}
    </Page>
  )
}

// Archived courses: collapsed by default, with Restore (task 023).
function ArchiveSection({ courses }: { courses: readonly Course[] }) {
  const { t } = useTranslation('courses')
  const writes = useCourseWrites()
  return (
    <details className={styles.archive}>
      <summary>{t('archive.title', { count: courses.length })}</summary>
      <p className={styles.muted}>{t('archive.hint')}</p>
      <ul className={styles.tasks}>
        {courses.map((course) => (
          <li key={course.id} className={styles.task}>
            <div className={styles.taskLine}>
              <span>{course.name}</span>
              <Button
                variant="ghost"
                aria-label={t('course.restoreLabel', { name: course.name })}
                disabled={writes.setCourseArchived.isPending}
                onClick={() => writes.setCourseArchived.mutate([course.id, false])}
              >
                {t('course.restore')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {writes.setCourseArchived.isError && <WriteFailed />}
    </details>
  )
}
