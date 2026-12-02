import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useCourses, useSetTaskDone, useTasks } from '@/data/courses/useCourses'
import { useToday } from '@/data/stats/useStats'
import { todayTasks } from '@/domain/courses/todayTasks'
import { Card } from '@/shared/ui/Card'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import { CardState } from './CardState'
import styles from './HomePage.module.css'

// Today's tasks (UI_UX.md §2.2, #67, task 038-v2): open tasks plus the ones done today,
// without the tasks of archived courses; at most six, the rest behind "+N more tasks". A task
// can be marked done here (the shared, optimistic write of data/courses).
export function TodayTasksCard() {
  const { t } = useTranslation('home')
  const courses = useCourses()
  const tasks = useTasks()
  const today = useToday()
  const setDone = useSetTaskDone()

  const add = (
    <Link to="/courses" className={styles.link} aria-label={t('tasks.addLabel')}>
      {t('tasks.add')}
    </Link>
  )
  const queries = [courses, tasks, today]
  let content
  if (queries.some((q) => q.isError)) {
    content = (
      <CardState
        state="failed"
        retry={() => queries.filter((q) => q.isError).forEach((q) => void q.refetch())}
      />
    )
  } else if (!courses.data || !tasks.data || !today.data) {
    content = <CardState state="loading" />
  } else {
    const list = todayTasks(courses.data, tasks.data, today.data)
    const courseName = new Map(courses.data.map((c) => [c.id, c.name]))
    content =
      list.shown.length === 0 ? (
        <div className={styles.emptyTasks}>
          <p className={styles.note}>{t('tasks.empty')}</p>
          <Link to="/courses" className={styles.link}>
            {t('tasks.goToCourses')}
          </Link>
        </div>
      ) : (
        <>
          <ul className={styles.tasks}>
            {list.shown.map((task) => {
              const course = task.course_id ? courseName.get(task.course_id) : undefined
              return (
                <li key={task.id} className={styles.task}>
                  <label className={styles.taskLabel}>
                    <input
                      type="checkbox"
                      checked={task.done_at !== null}
                      disabled={setDone.isPending}
                      onChange={(event) => setDone.mutate([task.id, event.target.checked])}
                    />
                    <span className={styles.taskText}>
                      <span className={task.done_at !== null ? styles.taskDone : undefined}>{task.title}</span>
                      {course && <span className={styles.taskCourse}>{course}</span>}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          {list.more > 0 && (
            <Link to="/courses" className={styles.link}>
              {t('tasks.more', { count: list.more })}
            </Link>
          )}
        </>
      )
  }

  return (
    <Card title={t('tasks.title')} action={add} className={styles.tasksCard}>
      {setDone.isError && (
        <p role="alert" className={styles.errorLine}>
          <ErrorIcon />
          {t('tasks.saveFailed')}
        </p>
      )}
      {content}
    </Card>
  )
}
