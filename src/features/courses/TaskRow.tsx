import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  TASK_TITLE_MAX,
  taskTitleSchema,
  type Course,
  type Task,
} from '@/data/courses/coursesSchemas'
import { Button } from '@/shared/ui/Button'
import styles from './CoursesPage.module.css'
import { TextForm } from './TextForm'
import { useCourseWrites } from './useCourses'
import { WriteFailed } from './WriteFailed'

type Props = {
  task: Task
  /** Active courses, for moving the task to another course. */
  courses: readonly Course[]
}

// One task: a checkbox to mark it done, Edit (title and course) and Delete, confirmed in the
// page (no browser dialog). Done tasks stay in the list, below the open ones (task 023).
export function TaskRow({ task, courses }: Props) {
  const { t } = useTranslation('courses')
  const writes = useCourseWrites()
  const [mode, setMode] = useState<'view' | 'edit' | 'confirmDelete'>('view')
  const [courseId, setCourseId] = useState(task.course_id)
  const selectId = useId()
  const done = task.done_at !== null
  const failed = writes.setTaskDone.isError || writes.deleteTask.isError

  if (mode === 'edit') {
    return (
      <li className={styles.task}>
        <TextForm
          id={`task-title-${task.id}`}
          label={t('task.titleLabel')}
          submitLabel={t('save')}
          initialValue={task.title}
          schema={taskTitleSchema}
          limit={TASK_TITLE_MAX}
          autoFocus
          onSubmit={async (title) => {
            await writes.updateTask.mutateAsync([task.id, { title, courseId }])
            setMode('view')
          }}
          onCancel={() => {
            setCourseId(task.course_id)
            setMode('view')
          }}
        >
          <div className={styles.selectField}>
            <label htmlFor={selectId}>{t('task.courseLabel')}</label>
            <select
              id={selectId}
              value={courseId ?? ''}
              onChange={(event) => setCourseId(event.target.value || null)}
            >
              <option value="">{t('task.noCourse')}</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name}
                </option>
              ))}
            </select>
          </div>
        </TextForm>
      </li>
    )
  }

  return (
    <li className={styles.task}>
      <div className={styles.taskLine}>
        <label className={styles.taskLabel}>
          <input
            type="checkbox"
            checked={done}
            disabled={writes.setTaskDone.isPending}
            onChange={(event) => writes.setTaskDone.mutate([task.id, event.target.checked])}
          />
          <span className={done ? styles.doneTitle : undefined}>{task.title}</span>
        </label>
        {mode === 'view' && (
          <div className={styles.rowButtons}>
            <Button
              variant="ghost"
              aria-label={t('task.editLabel', { title: task.title })}
              onClick={() => setMode('edit')}
            >
              {t('task.edit')}
            </Button>
            <Button
              variant="ghost"
              aria-label={t('task.deleteLabel', { title: task.title })}
              onClick={() => setMode('confirmDelete')}
            >
              {t('task.delete')}
            </Button>
          </div>
        )}
      </div>
      {mode === 'confirmDelete' && (
        <div className={styles.confirm} role="group" aria-label={t('task.deleteConfirm')}>
          <span>{t('task.deleteConfirm')}</span>
          <Button
            variant="secondary"
            autoFocus
            disabled={writes.deleteTask.isPending}
            onClick={() => writes.deleteTask.mutate([task.id], { onSuccess: () => setMode('view') })}
          >
            {t('task.delete')}
          </Button>
          <Button variant="ghost" onClick={() => setMode('view')}>
            {t('cancel')}
          </Button>
        </div>
      )}
      {failed && <WriteFailed />}
    </li>
  )
}
