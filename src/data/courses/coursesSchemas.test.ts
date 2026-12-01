import { describe, expect, it } from 'vitest'
import { mapCourseWriteError } from './coursesErrors'
import {
  COURSE_NAME_MAX,
  courseNameKey,
  courseNameSchema,
  courseSchema,
  firstErrorCode,
  TASK_TITLE_MAX,
  taskTitleSchema,
} from './coursesSchemas'

// The same limits as the database CHECKs (supabase/tests/courses_and_tasks_test.sql, task 022).

function errorOf(schema: typeof courseNameSchema, value: string) {
  const result = schema.safeParse(value)
  return result.success ? null : firstErrorCode(result.error)
}

describe('courseNameSchema', () => {
  it('trims the name', () => {
    expect(courseNameSchema.parse('  Math  ')).toBe('Math')
  })

  it('refuses an empty name or one of only spaces', () => {
    expect(errorOf(courseNameSchema, '')).toBe('nameRequired')
    expect(errorOf(courseNameSchema, '   ')).toBe('nameRequired')
  })

  it(`accepts ${COURSE_NAME_MAX} characters (Turkish letters too) and refuses one more`, () => {
    expect(errorOf(courseNameSchema, 'ç'.repeat(COURSE_NAME_MAX))).toBeNull()
    expect(errorOf(courseNameSchema, 'a'.repeat(COURSE_NAME_MAX + 1))).toBe('nameTooLong')
  })

  it('counts the length after trimming', () => {
    expect(errorOf(courseNameSchema, ` ${'a'.repeat(COURSE_NAME_MAX)} `)).toBeNull()
  })
})

describe('taskTitleSchema', () => {
  it('trims the title and refuses an empty one', () => {
    expect(taskTitleSchema.parse(' Chapter 1 ')).toBe('Chapter 1')
    expect(errorOf(taskTitleSchema, ' ')).toBe('titleRequired')
  })

  it(`accepts ${TASK_TITLE_MAX} characters and refuses one more`, () => {
    expect(errorOf(taskTitleSchema, 'ş'.repeat(TASK_TITLE_MAX))).toBeNull()
    expect(errorOf(taskTitleSchema, 'a'.repeat(TASK_TITLE_MAX + 1))).toBe('titleTooLong')
  })
})

describe('courseNameKey', () => {
  it('compares like the database index: trimmed, case-insensitive', () => {
    expect(courseNameKey(' MATH ')).toBe(courseNameKey('math'))
    expect(courseNameKey('Çizim')).toBe(courseNameKey('çizim'))
  })

  it('keeps the known İ limitation of the database (OPEN_QUESTIONS #84)', () => {
    expect(courseNameKey('Ingilizce')).toBe(courseNameKey('ingilizce'))
    expect(courseNameKey('İngilizce')).not.toBe(courseNameKey('ingilizce'))
  })
})

describe('mapCourseWriteError', () => {
  it('maps the unique-name violation and nothing else', () => {
    expect(mapCourseWriteError({ code: '23505' })).toBe('nameTaken')
    expect(mapCourseWriteError({ code: '23514' })).toBe('unknown')
    expect(mapCourseWriteError({})).toBe('unknown')
  })
})

describe('courseSchema', () => {
  it('parses a row from the database and refuses a malformed one', () => {
    const row = {
      id: '0b9a4c3e-8f1d-4a52-9c6e-2d7f1a3b5c8e',
      name: 'Math',
      archived_at: null,
      created_at: '2026-12-01T19:21:45.123+00:00',
    }
    expect(courseSchema.parse(row)).toEqual(row)
    expect(courseSchema.safeParse({ ...row, id: 'not-a-uuid' }).success).toBe(false)
  })
})
