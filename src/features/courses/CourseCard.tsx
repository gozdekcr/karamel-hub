import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  COURSE_NAME_MAX,
  courseNameSchema,
  TASK_TITLE_MAX,
  taskTitleSchema,
  type Course,
  type CourseErrorCode,
  type Task,
} from '@/data/courses/coursesSchemas'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import styles from './CoursesPage.module.css'
import { TaskRow } from './TaskRow'
import { TextForm } from './TextForm'
import { useCourseWrites } from './useCourses'
import { WriteFailed } from './WriteFailed'

type Props = {
  /** null: the "Tasks without a course" card. */
  course: Course | null
  tasks: readonly Task[]
  activeCourses: readonly Course[]
  /** Checks a new name against all the user's courses (archived included). */
  checkName: (name: string, exceptId?: string) => CourseErrorCode | null
}

// A course with its tasks (rename, archive, add task), or the card of tasks without a course.
export function CourseCard({ course, tasks, activeCourses, checkName }: Props) {
  const { t } = useTranslation('courses')
  const writes = useCourseWrites()
  const [renaming, setRenaming] = useState(false)
  const key = course?.id ?? 'none'

  let actions: ReactNode = null
  if (course && !renaming) {
    actions = (
      <span className={styles.rowButtons}>
        <Button
          variant="ghost"
          aria-label={t('course.renameLabel', { name: course.name })}
          onClick={() => setRenaming(true)}
        >
          {t('course.rename')}
        </Button>
        <Button
          variant="ghost"
          aria-label={t('course.archiveLabel', { name: course.name })}
          disabled={writes.setCourseArchived.isPending}
          onClick={() => writes.setCourseArchived.mutate([course.id, true])}
        >
          {t('course.archive')}
        </Button>
      </span>
    )
  }

  return (
    <Card title={course ? course.name : t('noCourse.title')} action={actions}>
      {writes.setCourseArchived.isError && <WriteFailed />}
      {course && renaming && (
        <TextForm
          id={`course-name-${course.id}`}
          label={t('course.nameLabel')}
          submitLabel={t('save')}
          initialValue={course.name}
          schema={courseNameSchema}
          limit={COURSE_NAME_MAX}
          check={(name) => checkName(name, course.id)}
          autoFocus
          onSubmit={async (name) => {
            await writes.renameCourse.mutateAsync([course.id, name])
            setRenaming(false)
          }}
          onCancel={() => setRenaming(false)}
        />
      )}
      {tasks.length > 0 ? (
        <ul className={styles.tasks}>
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} courses={activeCourses} />
          ))}
        </ul>
      ) : (
        <p className={styles.muted}>{course ? t('course.noTasks') : t('noCourse.noTasks')}</p>
      )}
      <TextForm
        id={`new-task-${key}`}
        label={t('task.addLabel')}
        submitLabel={t('task.add')}
        schema={taskTitleSchema}
        limit={TASK_TITLE_MAX}
        onSubmit={(title) => writes.addTask.mutateAsync([title, course?.id ?? null])}
      />
    </Card>
  )
}
