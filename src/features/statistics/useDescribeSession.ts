import { useTranslation } from 'react-i18next'
import { useCourses, useTasks } from '@/data/courses/useCourses'
import type { HistorySession } from '@/data/sessions/sessionsSchemas'
import { endDayOffset, localClock, localDay } from '@/domain/sessions/history'
import { useStatsFormat } from './format'

/** The texts of one session, shared by the row and the delete dialog. */
export function useDescribeSession() {
  const { t } = useTranslation('statistics')
  const format = useStatsFormat()
  const courses = useCourses().data ?? []
  const tasks = useTasks().data ?? []

  return (session: HistorySession) => {
    const day = format.dayShort(localDay(session.startLocal))
    const from = localClock(session.startLocal)
    const to = localClock(session.endLocal)
    const course = courses.find((c) => c.id === session.courseId)
    const task = tasks.find((candidate) => candidate.id === session.taskId)
    const courseText = course
      ? course.archived_at === null
        ? course.name
        : `${course.name} ${t('courses.archived')}`
      : t('history.noCourse')
    return {
      day,
      times: `${from}–${to}`,
      later: endDayOffset(session.startLocal, session.endLocal),
      when: t('history.when', { day, from, to }),
      links: task ? `${courseText} · ${task.title}` : courseText,
      studied: format.duration(Math.floor(session.studySeconds / 60)),
    }
  }
}
